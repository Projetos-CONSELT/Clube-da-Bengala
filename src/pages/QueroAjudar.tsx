import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, Heart, MapPin, CheckCircle2 } from 'lucide-react';
import { useViaCEP } from '@/hooks/useViaCEP';
import { useGeocoding } from '@/hooks/useGeocoding';
import { useCreateColaborador } from '@/hooks/useColaboradores';
import { useNucleosQuery } from '@/hooks/useNucleos';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cleanCPF, formatCPF, formatPhone, formatCEP } from '@/utils/cpf';
import { MapSelector, type Nucleo } from '@/components/MapSelector';

function calculateDistance(lat1: number, lon1: number, lat2: number | null, lon2: number | null): number {
  if (!lat2 || !lon2) return 9999;
  const R = 6371; // Radius of the earth in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2)
    ;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in km
  return d;
}

const formSchema = z.object({
  nome_completo: z.string().min(3, 'Nome completo é obrigatório'),
  cpf: z
    .string()
    .min(1, 'CPF é obrigatório')
    .refine((val) => cleanCPF(val).length === 11, {
      message: 'CPF incompleto (digite os 11 números)',
    }),
  email: z
    .string()
    .min(1, 'E-mail é obrigatório')
    .email('E-mail inválido'),
  whatsapp: z
    .string()
    .min(1, 'WhatsApp é obrigatório')
    .refine((val) => cleanCPF(val).length >= 10 && cleanCPF(val).length <= 11, {
      message: 'WhatsApp incompleto (digite DDD + número)',
    }),
  cep: z
    .string()
    .min(1, 'CEP é obrigatório')
    .refine((val) => cleanCPF(val).length === 8, {
      message: 'CEP incompleto (digite os 8 números)',
    }),
  endereco_completo: z.string().min(5, 'Endereço completo é obrigatório'),
  numero: z.string().min(1, 'Número é obrigatório'),
  nucleo_id: z.string().uuid("Por favor, selecione um núcleo válido"),
  modalidades: z.array(z.string()).min(1, 'Selecione pelo menos uma modalidade de ajuda'),
  aceitou_termo: z.boolean().refine((val) => val === true, {
    message: 'Você precisa aceitar o Termo de Voluntariado',
  }),
});

type FormValues = z.infer<typeof formSchema>;

const MODALIDADES_DISPONIVEIS = [
  'Ponto de Arrecadação (PA)',
  'Logística/Transporte',
  'Apoio no Núcleo',
];

export default function QueroAjudar() {
  const { toast } = useToast();
  const viaCep = useViaCEP();
  const geocoding = useGeocoding();
  const createMut = useCreateColaborador();
  const nucleosQuery = useNucleosQuery();
  const [isSuccess, setIsSuccess] = useState(false);
  const [coordinates, setCoordinates] = useState<{ latitude: number; longitude: number } | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [nucleosProximos, setNucleosProximos] = useState<Nucleo[]>([]);
  const [termoUrl, setTermoUrl] = useState<string | null>(null);
  const [isTermoModalOpen, setIsTermoModalOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    async function fetchTermo() {
      try {
        const { data } = await supabase
          .from('configuracoes_sistema')
          .select('valor')
          .eq('chave', 'termo_voluntariado_url')
          .maybeSingle();
        
        if (data && data.valor) {
          const rawVal = data.valor as unknown;
          if (typeof rawVal === 'string') {
            setTermoUrl(rawVal);
          } else if (rawVal && typeof rawVal === 'object' && 'url' in (rawVal as Record<string, unknown>)) {
            const urlVal = (rawVal as Record<string, unknown>).url;
            if (typeof urlVal === 'string') setTermoUrl(urlVal);
          }
        }
      } catch (err) {
        console.error("Erro ao buscar URL do termo", err);
      }
    }
    fetchTermo();
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      nome_completo: '',
      cpf: '',
      email: '',
      whatsapp: '',
      cep: '',
      endereco_completo: '',
      numero: '',
      nucleo_id: '',
      modalidades: [],
      aceitou_termo: false,
    },
  });

  const modalidadesSelecionadas = watch('modalidades');
  const aceitou_termo = watch('aceitou_termo');
  const nucleo_id_selecionado = watch('nucleo_id');
  const endereco_completo = watch('endereco_completo');
  const numero = watch('numero');

  useEffect(() => {
    if (endereco_completo && numero && endereco_completo.length > 5) {
      const fetchGeo = async () => {
        setGeoLoading(true);
        const fullAddress = `${endereco_completo.split(',')[0]}, ${numero}, ${endereco_completo.split(',').slice(1).join(',').trim()}`;
        const enderecoLimpo = fullAddress.replace(' - ', ', ').replace('/', ', ') + ', Brasil';
        try {
          const coords = await geocoding.fetchCoordinates(enderecoLimpo);
          if (coords) {
            setCoordinates(coords);
            
            // Calcula distâncias
            const allNucleos = nucleosQuery.data || [];
            const formatados: Nucleo[] = allNucleos.map((n) => {
              const addr = n.endereco || [n.rua, n.numero, n.bairro, n.cidade, n.estado].filter(Boolean).join(', ');
              return {
                id: n.id,
                nome: n.nome,
                endereco: addr,
                latitude: Number(n.latitude) || 0,
                longitude: Number(n.longitude) || 0,
                distancia_km: calculateDistance(coords.latitude, coords.longitude, Number(n.latitude), Number(n.longitude)),
              };
            }).sort((a, b) => a.distancia_km - b.distancia_km);
            
            setNucleosProximos(formatados);
          }
        } catch (e) {
          console.error(e);
          setFallbackMode(true);
        } finally {
          setGeoLoading(false);
        }
      };
      const timeoutId = setTimeout(fetchGeo, 1000); // debounce 1s
      return () => clearTimeout(timeoutId);
    }
  }, [endereco_completo, numero, nucleosQuery.data]);

  const handleCepBlur = async (e: React.FocusEvent<HTMLInputElement>) => {
    const rawCep = cleanCPF(e.target.value);
    if (rawCep.length === 8) {
      const data = await viaCep.fetchCEP(rawCep);
      if (data && !data.erro) {
        setValue('endereco_completo', `${data.logradouro}, ${data.bairro} - ${data.localidade}/${data.uf}`);
      }
    }
  };

  const onSubmit = async (data: FormValues) => {
    let lat: number | null = null;
    let lng: number | null = null;
    
    // Concatena o endereço com o número para a geocodificação e salvamento
    const fullAddress = `${data.endereco_completo.split(',')[0]}, ${data.numero}, ${data.endereco_completo.split(',').slice(1).join(',').trim()}`;

    // Substitui a barra por vírgula e remove o traço para ajudar a API de mapas
    const enderecoLimpo = fullAddress
      .replace(' - ', ', ')
      .replace('/', ', ') + ', Brasil';

    try {
      // Tentativa de geocodificação
      const coords = await geocoding.fetchCoordinates(enderecoLimpo);
      if (coords) {
        lat = coords.latitude;
        lng = coords.longitude;
      }
    } catch (err: any) {
      console.error('❌ Erro detalhado no Geocoding:', err.message || err);
      if (data.modalidades.includes('Ponto de Arrecadação (PA)')) {
        toast({
          variant: "default",
          title: "Aviso de Localização",
          description: "Não conseguimos mapear seu endereço automaticamente. Um gerente ajustará isso em breve."
        });
      }
    }

    createMut.mutate(
      {
        nome_completo: data.nome_completo,
        cpf: data.cpf.replace(/\D/g, ''),
        email: data.email || null,
        whatsapp: data.whatsapp.replace(/\D/g, ''),
        cep: data.cep.replace(/\D/g, ''),
        endereco_completo: fullAddress,
        nucleo_id: data.nucleo_id,
        modalidades: data.modalidades.map((m) => m === 'Ponto de Arrecadação (PA)' ? 'PA' : m),
        aceitou_termo: data.aceitou_termo,
        latitude: lat,
        longitude: lng,
        is_ativo: false,
      },
      {
        onSuccess: () => {
          setIsSuccess(true);
        },
        onError: (err: any) => {
          toast({
            variant: 'destructive',
            title: 'Erro no cadastro',
            description: err?.message || 'Houve um problema ao enviar seus dados. Tente novamente.',
          });
        },
      }
    );
  };

  if (isSuccess) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <Card className="max-w-md w-full shadow-lg border-green-200">
          <CardContent className="pt-10 pb-8 px-8 text-center space-y-6">
            <div className="mx-auto w-16 h-16 bg-green-100 rounded-full flex items-center justify-center text-green-600 mb-4 shadow-inner">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Cadastro Recebido!</h2>
            <p className="text-slate-600">
              Muito obrigado por querer ajudar o Clube da Bengala. Nossa equipe analisará seu cadastro e entrará em contato em breve pelo WhatsApp informado.
            </p>
            <p className="text-sm font-semibold text-blue-600 bg-blue-50 p-3 rounded-lg border border-blue-100">
              Seu cadastro foi enviado para a triagem do núcleo selecionado e ficará ativo após aprovação da equipe.
            </p>
            <div className="pt-4">
              <Button onClick={() => navigate('/login')} className="w-full bg-slate-900 hover:bg-slate-800">
                Voltar para o Login
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const isSubmitting = createMut.isPending || geocoding.loading;

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 flex flex-col items-center">
      <div className="max-w-2xl w-full space-y-8">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 mb-4 shadow-sm">
            <Heart className="w-8 h-8" />
          </div>
          <h2 className="text-3xl font-extrabold text-slate-900">Seja um Voluntário</h2>
          <p className="mt-4 text-lg text-slate-600">
            Junte-se ao Clube da Bengala e nos ajude a transformar vidas através da mobilidade.
          </p>
        </div>

        <Card className="shadow-lg border-0 ring-1 ring-slate-200">
          <CardHeader className="bg-slate-900 text-white rounded-t-xl pb-6">
            <CardTitle className="text-xl">Formulário de Cadastro</CardTitle>
            <CardDescription className="text-slate-300">
              Preencha os dados abaixo. Seus dados estarão seguros conosco.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-8">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="nome_completo">Nome Completo *</Label>
                  <Input id="nome_completo" placeholder="Seu nome completo" {...register('nome_completo')} />
                  {errors.nome_completo && <p className="text-xs text-red-500">{errors.nome_completo.message}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="cpf">CPF *</Label>
                  <Input
                    id="cpf"
                    placeholder="000.000.000-00"
                    maxLength={14}
                    {...register('cpf')}
                    value={watch('cpf') || ''}
                    onChange={(e) => {
                      const formatted = formatCPF(e.target.value);
                      setValue('cpf', formatted, { shouldValidate: true, shouldDirty: true });
                    }}
                  />
                  {errors.cpf && <p className="text-xs text-red-500">{errors.cpf.message}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="whatsapp">WhatsApp *</Label>
                  <Input
                    id="whatsapp"
                    placeholder="(00) 00000-0000"
                    maxLength={15}
                    {...register('whatsapp')}
                    value={watch('whatsapp') || ''}
                    onChange={(e) => {
                      const formatted = formatPhone(e.target.value);
                      setValue('whatsapp', formatted, { shouldValidate: true, shouldDirty: true });
                    }}
                  />
                  {errors.whatsapp && <p className="text-xs text-red-500">{errors.whatsapp.message}</p>}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">E-mail *</Label>
                  <Input id="email" type="email" placeholder="seu@email.com" {...register('email')} />
                  {errors.email && <p className="text-xs text-red-500">{errors.email.message}</p>}
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-slate-100">
                <h3 className="font-semibold flex items-center gap-2 text-slate-800">
                  <MapPin className="w-5 h-5 text-blue-600" /> Endereço
                </h3>
                
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <div className="space-y-2 md:col-span-1">
                    <Label htmlFor="cep">CEP *</Label>
                    <Input
                      id="cep"
                      placeholder="00000-000"
                      maxLength={9}
                      {...register('cep')}
                      value={watch('cep') || ''}
                      onChange={(e) => {
                        const formatted = formatCEP(e.target.value);
                        setValue('cep', formatted, { shouldValidate: true, shouldDirty: true });
                      }}
                      onBlur={handleCepBlur}
                    />
                    {errors.cep && <p className="text-xs text-red-500">{errors.cep.message}</p>}
                  </div>
                  
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="endereco_completo">Endereço Completo *</Label>
                    <Input id="endereco_completo" placeholder="Rua, Bairro, Cidade - UF" {...register('endereco_completo')} />
                    {errors.endereco_completo && <p className="text-xs text-red-500">{errors.endereco_completo.message}</p>}
                  </div>

                  <div className="space-y-2 md:col-span-1">
                    <Label htmlFor="numero">Número *</Label>
                    <Input id="numero" placeholder="Ex: 123" {...register('numero')} />
                    {errors.numero && <p className="text-xs text-red-500">{errors.numero.message}</p>}
                  </div>
                </div>
                {viaCep.loading && <p className="text-xs text-blue-500 flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Buscando CEP...</p>}
                {viaCep.error && <p className="text-xs text-red-500">{viaCep.error}</p>}
              </div>

              <div className="space-y-4 pt-4 border-t border-slate-100">
                <h3 className="font-semibold text-slate-800">Como você deseja ajudar? *</h3>
                <p className="text-sm text-slate-500">Selecione uma ou mais modalidades de voluntariado.</p>
                
                <div className="grid gap-3 mt-3">
                  {MODALIDADES_DISPONIVEIS.map((mod) => (
                    <div key={mod} className="flex items-center space-x-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors">
                      <Checkbox 
                        id={mod} 
                        checked={modalidadesSelecionadas?.includes(mod)}
                        onCheckedChange={(checked: boolean | 'indeterminate') => {
                          const current = modalidadesSelecionadas || [];
                          if (checked) {
                            setValue('modalidades', [...current, mod], { shouldValidate: true });
                          } else {
                            setValue('modalidades', current.filter((m) => m !== mod), { shouldValidate: true });
                          }
                        }}
                      />
                      <Label htmlFor={mod} className="font-medium cursor-pointer flex-1">{mod}</Label>
                    </div>
                  ))}
                </div>
                {errors.modalidades && <p className="text-xs text-red-500">{errors.modalidades.message}</p>}
              </div>

              <div className="space-y-4 pt-4 border-t border-slate-100">
                <h3 className="font-semibold text-slate-800">Vínculo *</h3>
                <div className="space-y-2">
                  <Label>Qual núcleo você deseja ajudar?</Label>
                  
                  {geoLoading && <p className="text-sm text-slate-500 flex items-center gap-2 mb-3"><Loader2 className="w-4 h-4 animate-spin text-blue-600" /> Localizando endereço no mapa...</p>}
                  
                  {(!coordinates && !geoLoading) && <p className="text-sm text-amber-600 mb-2 mt-1">Preencha o CEP e Endereço para localizar os núcleos mais próximos de você. Ou apenas escolha diretamente no mapa.</p>}
                  
                  <div className="rounded-lg overflow-hidden border border-slate-200 h-[400px]">
                    <MapSelector
                      nucleos={nucleosProximos.length > 0 ? nucleosProximos : (nucleosQuery.data?.map(n => ({
                        id: n.id,
                        nome: n.nome,
                        endereco: n.endereco || [n.rua, n.numero, n.bairro, n.cidade, n.estado].filter(Boolean).join(', '),
                        latitude: Number(n.latitude) || 0,
                        longitude: Number(n.longitude) || 0,
                        distancia_km: 0
                      })) || [])}
                      userLocation={coordinates || { latitude: -15.793889, longitude: -47.882778 }}
                      selectedNucleoId={nucleo_id_selecionado}
                      onSelectNucleo={(n) => setValue('nucleo_id', n.id, { shouldValidate: true })}
                    />
                  </div>
                  {errors.nucleo_id && <p className="text-xs text-red-500">{errors.nucleo_id.message}</p>}
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="flex items-start space-x-3 bg-amber-50 p-4 rounded-lg border border-amber-200">
                  <Checkbox 
                    id="aceitou_termo" 
                    className="mt-1 border-amber-400 data-[state=checked]:bg-amber-600 data-[state=checked]:border-amber-600"
                    checked={aceitou_termo}
                    onCheckedChange={(checked: boolean | 'indeterminate') => setValue('aceitou_termo', checked === true, { shouldValidate: true })}
                  />
                  <div className="space-y-1">
                    <Label htmlFor="aceitou_termo" className="font-medium text-amber-900 cursor-pointer">
                      Declaro que li e aceito o{' '}
                      {termoUrl ? (
                        <a href={termoUrl} target="_blank" rel="noopener noreferrer" className="underline hover:text-amber-700">Termo de Voluntariado</a>
                      ) : (
                        <button type="button" onClick={(e) => { e.preventDefault(); setIsTermoModalOpen(true); }} className="underline hover:text-amber-700 font-medium">Termo de Voluntariado</button>
                      )}
                      , nos termos da Lei nº 9.608/1998.
                    </Label>
                    <p className="text-xs text-amber-700">
                      O trabalho voluntário não gera vínculo empregatício, nem obrigação de natureza trabalhista, previdenciária ou afim.
                    </p>
                  </div>
                </div>
                {errors.aceitou_termo && <p className="text-xs text-red-500">{errors.aceitou_termo.message}</p>}
              </div>

              <div className="pt-6">
                <Button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white shadow-md h-12 text-lg rounded-xl"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Processando...
                    </>
                  ) : (
                    'Enviar Cadastro'
                  )}
                </Button>
              </div>

            </form>
          </CardContent>
        </Card>
      </div>

      <Dialog open={isTermoModalOpen} onOpenChange={setIsTermoModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Termo em atualização</DialogTitle>
            <DialogDescription>
              O Termo de Voluntariado está sendo atualizado pela nossa equipe. Por favor, tente novamente mais tarde ou prossiga com o cadastro se já estiver ciente das diretrizes (conforme o caso, sujeito à liberação do sistema).
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end pt-4">
            <Button onClick={() => setIsTermoModalOpen(false)}>Entendi</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
