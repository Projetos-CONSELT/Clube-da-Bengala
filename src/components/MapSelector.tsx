import React, { useMemo, useState } from 'react';
import Map, { Marker, NavigationControl } from 'react-map-gl';
import { MapPin, Navigation } from 'lucide-react';
import 'mapbox-gl/dist/mapbox-gl.css';

export interface Nucleo {
  id: string;
  nome: string;
  endereco: string;
  latitude: number;
  longitude: number;
  distancia_km: number;
}

interface MapSelectorProps {
  userLocation: { latitude: number; longitude: number };
  nucleos: Nucleo[];
  selectedNucleoId?: string;
  onSelectNucleo: (nucleo: Nucleo) => void;
  loading?: boolean;
}

export function MapSelector({ userLocation, nucleos, selectedNucleoId, onSelectNucleo, loading }: MapSelectorProps) {
  const token = import.meta.env.VITE_MAPBOX_ACCESS_TOKEN;
  
  const mapRef = React.useRef<any>(null);

  // Viewport inicial focado no usuário
  const [viewState, setViewState] = useState({
    longitude: userLocation.longitude,
    latitude: userLocation.latitude,
    zoom: 10
  });

  // Atualiza o bounds do mapa sempre que a location do usuário ou os núcleos mudarem
  React.useEffect(() => {
    if (mapRef.current && nucleos.length > 0) {
      // Calcular bounds envolvendo user e o primeiro nucleo mais próximo (ou selected)
      const targetNucleo = selectedNucleoId ? nucleos.find(n => n.id === selectedNucleoId) : nucleos[0];
      
      if (targetNucleo && targetNucleo.latitude && targetNucleo.longitude) {
        let minLng = Math.min(userLocation.longitude, targetNucleo.longitude);
        let minLat = Math.min(userLocation.latitude, targetNucleo.latitude);
        let maxLng = Math.max(userLocation.longitude, targetNucleo.longitude);
        let maxLat = Math.max(userLocation.latitude, targetNucleo.latitude);

        // Evita zoom extremo quando o usuário e o núcleo têm coordenadas coincidentes (OBS-02)
        if (Math.abs(maxLng - minLng) < 0.001) {
          minLng -= 0.005;
          maxLng += 0.005;
        }
        if (Math.abs(maxLat - minLat) < 0.001) {
          minLat -= 0.005;
          maxLat += 0.005;
        }

        mapRef.current.fitBounds(
          [
            [minLng, minLat],
            [maxLng, maxLat]
          ],
          { padding: 60, duration: 1000 }
        );
      }
    }
  }, [userLocation.latitude, userLocation.longitude, nucleos, selectedNucleoId]);

  if (!token) {
    return (
      <div className="p-4 bg-yellow-50 text-yellow-800 rounded-md border border-yellow-200">
        Mapa temporariamente indisponível. Utilize a seleção manual abaixo.
      </div>
    );
  }

  const selectedNucleo = nucleos.find(n => n.id === selectedNucleoId);

  return (
    <div className="w-full space-y-4">
      {/* Mapa */}
      <div className="w-full h-80 rounded-lg overflow-hidden border border-gray-300 shadow-sm relative">
        <Map
          ref={mapRef}
          {...viewState}
          onMove={(evt: any) => setViewState(evt.viewState)}
          mapStyle="mapbox://styles/mapbox/streets-v12"
          mapboxAccessToken={token}
        >
          <NavigationControl position="top-right" />
          
          {/* Marker do Usuário */}
          <Marker longitude={userLocation.longitude} latitude={userLocation.latitude} anchor="bottom">
            <div className="relative group cursor-help">
              <Navigation className="text-blue-600 w-8 h-8 fill-blue-600 shadow-lg drop-shadow-md" />
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-max bg-gray-900 text-white text-xs py-1 px-2 rounded">
                Sua localização
              </div>
            </div>
          </Marker>

          {/* Markers dos Núcleos (Pins Vermelhos) */}
          {nucleos
            .filter((n) => n.latitude != null && n.longitude != null && !isNaN(n.latitude) && !isNaN(n.longitude) && n.latitude !== 0 && n.longitude !== 0)
            .map((nucleo) => {
              const isSelected = nucleo.id === selectedNucleoId;
              const overlapsUser =
                Math.abs(nucleo.latitude - userLocation.latitude) < 0.0005 &&
                Math.abs(nucleo.longitude - userLocation.longitude) < 0.0005;
              return (
                <Marker
                  key={nucleo.id}
                  longitude={nucleo.longitude}
                  latitude={nucleo.latitude}
                  anchor="bottom"
                  offset={overlapsUser ? [26, 0] : [0, 0]}
                  onClick={(e: any) => {
                    e.originalEvent.stopPropagation();
                    onSelectNucleo(nucleo);
                  }}
                >
                  <div className={`cursor-pointer transition-transform hover:scale-110 ${isSelected ? 'scale-125 z-20' : 'z-10'}`} title={nucleo.nome}>
                    <MapPin 
                      className={`w-8 h-8 shadow-lg drop-shadow-md ${isSelected ? 'text-green-600 fill-green-600' : 'text-red-600 fill-red-600'}`} 
                    />
                  </div>
                </Marker>
              );
            })}
        </Map>

        {loading && (
          <div className="absolute inset-0 bg-white/50 backdrop-blur-sm flex items-center justify-center">
            <span className="text-sm font-medium text-gray-700 bg-white px-4 py-2 rounded-full shadow">
              Buscando núcleos próximos...
            </span>
          </div>
        )}
      </div>

      {/* Lista clicável complementar (OBS-02: seleção garantida mesmo com pinos sobrepostos) */}
      {nucleos.length > 0 && (
        <div role="listbox" aria-label="Núcleos disponíveis" className="flex flex-wrap gap-2">
          {nucleos.map((nucleo) => {
            const isSelected = nucleo.id === selectedNucleoId;
            return (
              <button
                key={nucleo.id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelectNucleo(nucleo)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  isSelected
                    ? 'bg-green-600 text-white border-green-700 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>{nucleo.nome}</span>
                {nucleo.distancia_km > 0 && (
                  <span className={isSelected ? 'text-green-100' : 'text-slate-400'}>
                    ({nucleo.distancia_km.toFixed(1).replace('.', ',')} km)
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Card de Confirmação */}
      {selectedNucleo ? (
        <div className="p-4 bg-green-50 border border-green-200 rounded-lg shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h4 className="font-semibold text-green-900 flex items-center gap-2">
              <MapPin className="w-4 h-4" />
              Núcleo Selecionado: {selectedNucleo.nome}
            </h4>
            <p className="text-sm text-green-800 mt-1">{selectedNucleo.endereco}</p>
          </div>
          <div className="bg-green-100 px-3 py-1.5 rounded-full border border-green-300 whitespace-nowrap">
            <span className="text-sm font-medium text-green-900">
              a {selectedNucleo.distancia_km.toFixed(1).replace('.', ',')} km
            </span>
          </div>
        </div>
      ) : (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800">
          Selecione um núcleo no mapa clicando em um dos marcadores vermelhos.
        </div>
      )}
    </div>
  );
}
