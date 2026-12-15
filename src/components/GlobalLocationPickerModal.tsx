import React, { useState, useEffect, useRef } from 'react';
import { 
  MapPin, 
  Crosshair, 
  Check, 
  X, 
  Loader2, 
  AlertCircle,
  Mic,
  MicOff,
  Volume2,
  ExternalLink,
  Search
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { apiFetch } from '../utils/apiClient';
import { loadGoogleMapsScript, geocodeAddressList, reverseGeocodeCoords } from '../utils/googleMaps';

export interface GlobalLocation {
  name: string;
  lat: number;
  lng: number;
  country: string;
  currency: string;
  currencyCode?: string;
  stateOrRegion?: string;
  flag?: string;
}

export const POPULAR_GLOBAL_LOCATIONS: GlobalLocation[] = [
  // Nigeria
  { name: 'Port Harcourt, Nigeria', lat: 4.8156, lng: 7.0498, country: 'Nigeria', currency: '₦', currencyCode: 'NGN', stateOrRegion: 'Rivers State', flag: '🇳🇬' },
  { name: 'Lagos, Nigeria', lat: 6.5244, lng: 3.3792, country: 'Nigeria', currency: '₦', currencyCode: 'NGN', stateOrRegion: 'Lagos State', flag: '🇳🇬' },
  { name: 'Abuja, Nigeria', lat: 9.0765, lng: 7.3986, country: 'Nigeria', currency: '₦', currencyCode: 'NGN', stateOrRegion: 'FCT', flag: '🇳🇬' },
  { name: 'Kano, Nigeria', lat: 12.0022, lng: 8.5920, country: 'Nigeria', currency: '₦', currencyCode: 'NGN', stateOrRegion: 'Kano State', flag: '🇳🇬' },
  { name: 'Ibadan, Nigeria', lat: 7.3775, lng: 3.9470, country: 'Nigeria', currency: '₦', currencyCode: 'NGN', stateOrRegion: 'Oyo State', flag: '🇳🇬' },
  { name: 'Enugu, Nigeria', lat: 6.4584, lng: 7.5464, country: 'Nigeria', currency: '₦', currencyCode: 'NGN', stateOrRegion: 'Enugu State', flag: '🇳🇬' },
  { name: 'Benin City, Nigeria', lat: 6.3350, lng: 5.6037, country: 'Nigeria', currency: '₦', currencyCode: 'NGN', stateOrRegion: 'Edo State', flag: '🇳🇬' },
  
  // Ghana, Kenya, South Africa, Cameroon, Uganda
  { name: 'Accra, Ghana', lat: 5.6037, lng: -0.1870, country: 'Ghana', currency: 'GH₵', currencyCode: 'GHS', stateOrRegion: 'Greater Accra', flag: '🇬🇭' },
  { name: 'Kumasi, Ghana', lat: 6.6885, lng: -1.6244, country: 'Ghana', currency: 'GH₵', currencyCode: 'GHS', stateOrRegion: 'Ashanti', flag: '🇬🇭' },
  { name: 'Nairobi, Kenya', lat: -1.2921, lng: 36.8219, country: 'Kenya', currency: 'KSh', currencyCode: 'KES', stateOrRegion: 'Nairobi', flag: '🇰🇪' },
  { name: 'Mombasa, Kenya', lat: -4.0435, lng: 39.6682, country: 'Kenya', currency: 'KSh', currencyCode: 'KES', stateOrRegion: 'Coast', flag: '🇰🇪' },
  { name: 'Johannesburg, South Africa', lat: -26.2041, lng: 28.0473, country: 'South Africa', currency: 'R', currencyCode: 'ZAR', stateOrRegion: 'Gauteng', flag: '🇿🇦' },
  { name: 'Cape Town, South Africa', lat: -33.9249, lng: 18.4241, country: 'South Africa', currency: 'R', currencyCode: 'ZAR', stateOrRegion: 'Western Cape', flag: '🇿🇦' },
  { name: 'Douala, Cameroon', lat: 4.0511, lng: 9.7679, country: 'Cameroon', currency: 'FCFA', currencyCode: 'XAF', stateOrRegion: 'Littoral', flag: '🇨🇲' },
  { name: 'Kampala, Uganda', lat: 0.3476, lng: 32.5825, country: 'Uganda', currency: 'USh', currencyCode: 'UGX', stateOrRegion: 'Central', flag: '🇺🇬' },
  { name: 'Cairo, Egypt', lat: 30.0444, lng: 31.2357, country: 'Egypt', currency: 'E£', currencyCode: 'EGP', stateOrRegion: 'Cairo', flag: '🇪🇬' },

  // UK & Europe
  { name: 'London, United Kingdom', lat: 51.5074, lng: -0.1278, country: 'United Kingdom', currency: '£', currencyCode: 'GBP', stateOrRegion: 'Greater London', flag: '🇬🇧' },
  { name: 'Manchester, United Kingdom', lat: 53.4808, lng: -2.2426, country: 'United Kingdom', currency: '£', currencyCode: 'GBP', stateOrRegion: 'Greater Manchester', flag: '🇬🇧' },
  { name: 'Paris, France', lat: 48.8566, lng: 2.3522, country: 'France', currency: '€', currencyCode: 'EUR', stateOrRegion: 'Île-de-France', flag: '🇫🇷' },
  { name: 'Berlin, Germany', lat: 52.5200, lng: 13.4050, country: 'Germany', currency: '€', currencyCode: 'EUR', stateOrRegion: 'Berlin', flag: '🇩🇪' },

  // Americas & Caribbean
  { name: 'New York, USA', lat: 40.7128, lng: -74.0060, country: 'United States', currency: '$', currencyCode: 'USD', stateOrRegion: 'New York', flag: '🇺🇸' },
  { name: 'Houston, Texas, USA', lat: 29.7604, lng: -95.3698, country: 'United States', currency: '$', currencyCode: 'USD', stateOrRegion: 'Texas', flag: '🇺🇸' },
  { name: 'Atlanta, Georgia, USA', lat: 33.7490, lng: -84.3880, country: 'United States', currency: '$', currencyCode: 'USD', stateOrRegion: 'Georgia', flag: '🇺🇸' },
  { name: 'Toronto, Canada', lat: 43.6532, lng: -79.3832, country: 'Canada', currency: 'CA$', currencyCode: 'CAD', stateOrRegion: 'Ontario', flag: '🇨🇦' },
  { name: 'Kingston, Jamaica', lat: 18.0179, lng: -76.8099, country: 'Jamaica', currency: 'J$', currencyCode: 'JMD', stateOrRegion: 'Surrey', flag: '🇯🇲' },
  { name: 'São Paulo, Brazil', lat: -23.5505, lng: -46.6333, country: 'Brazil', currency: 'R$', currencyCode: 'BRL', stateOrRegion: 'São Paulo', flag: '🇧🇷' },

  // Asia & Oceania
  { name: 'Mumbai, India', lat: 19.0760, lng: 72.8777, country: 'India', currency: '₹', currencyCode: 'INR', stateOrRegion: 'Maharashtra', flag: '🇮🇳' },
  { name: 'Dubai, UAE', lat: 25.2048, lng: 55.2708, country: 'United Arab Emirates', currency: 'AED', currencyCode: 'AED', stateOrRegion: 'Dubai', flag: '🇦🇪' },
  { name: 'Tokyo, Japan', lat: 35.6762, lng: 139.6503, country: 'Japan', currency: '¥', currencyCode: 'JPY', stateOrRegion: 'Kanto', flag: '🇯🇵' },
  { name: 'Sydney, Australia', lat: -33.8688, lng: 151.2093, country: 'Australia', currency: 'A$', currencyCode: 'AUD', stateOrRegion: 'New South Wales', flag: '🇦🇺' }
];


const PickerGoogleMap: React.FC<{
  apiKey: string;
  selectedLocation: GlobalLocation;
  center: { lat: number; lng: number };
  onMapClick?: (lat: number, lng: number) => void;
  onPickPreset?: (loc: GlobalLocation) => void;
}> = ({ apiKey, selectedLocation, center, onMapClick, onPickPreset }) => {
  const [cityFilter, setCityFilter] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    if (!apiKey) return;
    loadGoogleMapsScript(apiKey)
      .then(() => setIsLoaded(true))
      .catch((err) => console.warn('Failed to load Google Maps SDK:', err));
  }, [apiKey]);

  useEffect(() => {
    if (!isLoaded || !containerRef.current || mapInstanceRef.current) return;
    try {
      const google = (window as any).google;
      if (google?.maps) {
        const map = new google.maps.Map(containerRef.current, {
          center,
          zoom: 11,
          gestureHandling: 'greedy',
          disableDefaultUI: false
        });
        mapInstanceRef.current = map;

        if (onMapClick) {
          map.addListener('click', (e: any) => {
            if (e.latLng) {
              onMapClick(e.latLng.lat(), e.latLng.lng());
            }
          });
        }
      }
    } catch (err) {
      console.warn('Picker map instantiation error:', err);
    }
  }, [isLoaded]);

  useEffect(() => {
    if (!mapInstanceRef.current || !(window as any).google?.maps) return;
    const google = (window as any).google;
    try {
      mapInstanceRef.current.panTo(center);

      if (markerRef.current) {
        markerRef.current.setPosition(center);
      } else {
        markerRef.current = new google.maps.Marker({
          position: center,
          map: mapInstanceRef.current,
          title: 'Selected Location'
        });
      }
    } catch (err) {
      console.warn('Map marker update warning:', err);
    }
  }, [center.lat, center.lng]);

  if (!apiKey) {
    const q = cityFilter.trim().toLowerCase();
    const matches = POPULAR_GLOBAL_LOCATIONS.filter(
      (loc) =>
        !q ||
        loc.name.toLowerCase().includes(q) ||
        loc.country.toLowerCase().includes(q) ||
        (loc.currencyCode || '').toLowerCase().includes(q)
    );
    const osmUrl = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(String(center.lat))}&mlon=${encodeURIComponent(String(center.lng))}#map=11/${encodeURIComponent(String(center.lat))}/${encodeURIComponent(String(center.lng))}`;

    return (
      <div className="w-full h-full bg-slate-50 p-4 flex flex-col gap-3 text-left">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Search city, country, or currency (e.g. Lagos, Nairobi, London)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-semibold text-gray-800 outline-none focus:border-primary"
            />
          </div>
          <a
            href={osmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-gray-200 text-[11px] font-bold text-primary hover:bg-sky-50 no-underline shrink-0"
          >
            <span>OpenStreetMap</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <p className="text-[11px] text-gray-500 font-medium tabular-nums">
          Pinned: <span className="font-bold text-gray-800">{selectedLocation.name}</span> ({center.lat.toFixed(4)}, {center.lng.toFixed(4)})
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 overflow-y-auto pr-1 flex-1">
          {matches.map((loc) => {
            const isSelected = loc.name === selectedLocation.name;
            return (
              <button
                key={loc.name}
                type="button"
                onClick={() => onPickPreset?.(loc)}
                className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2 ${
                  isSelected
                    ? 'bg-primary text-white border-primary shadow-xs'
                    : 'bg-white text-gray-800 border-gray-200 hover:border-primary'
                }`}
              >
                <span className="text-base shrink-0">{loc.flag || '📍'}</span>
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate">{loc.name}</p>
                  <p className={`text-[10px] truncate ${isSelected ? 'text-white/85' : 'text-gray-500'}`}>
                    {loc.currency} {loc.currencyCode || ''}
                  </p>
                </div>
              </button>
            );
          })}
          {matches.length === 0 && (
            <p className="col-span-full text-xs text-gray-500 text-center py-8">
              No preset city matched &ldquo;{cityFilter}&rdquo;. Use 1-Tap GPS or Voice Search above.
            </p>
          )}
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-full min-h-[300px]" />;
};

interface GlobalLocationPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentLocation: GlobalLocation;
  onSelectLocation: (loc: GlobalLocation) => void;
}

export const GlobalLocationPickerModal: React.FC<GlobalLocationPickerModalProps> = ({
  isOpen,
  onClose,
  currentLocation,
  onSelectLocation
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [selectedLoc, setSelectedLoc] = useState<GlobalLocation>(currentLocation);
  const [isLocating, setIsLocating] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [, setRealitiesPreview] = useState<any>(null);
  const [, setIsLoadingRealities] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [voiceNotice, setVoiceNotice] = useState('');

  // Text-To-Speech helper for low-literacy accessibility
  const speakText = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSelectedLoc(currentLocation);
      fetchRealities(currentLocation);
      // Friendly audio prompt
      speakText(`Location map open. Tap interactive map or use the GPS locator button to select your town.`);
    } else {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }
  }, [isOpen, currentLocation]);

  const fetchRealities = async (loc: GlobalLocation) => {
    setIsLoadingRealities(true);
    try {
      const res = await apiFetch('/api/ai/location-realities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locationName: loc.name,
          lat: loc.lat,
          lng: loc.lng,
          country: loc.country
        })
      });
      if (res.ok) {
        const data = await res.json();
        setRealitiesPreview(data);
      }
    } catch (e) {
      console.warn("Could not fetch location realities preview:", e);
    } finally {
      setIsLoadingRealities(false);
    }
  };

  // Voice Speech Recognition for easy search without typing
  const handleVoiceSearch = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setVoiceNotice("Voice search is not supported on this browser.");
      setTimeout(() => setVoiceNotice(''), 4000);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      setIsListeningVoice(true);
      setVoiceNotice("🎙️ Listening... Say your city or town name");

      recognition.onresult = (event: any) => {
        const spokenText = event.results[0][0].transcript;
        setIsListeningVoice(false);
        setVoiceNotice(`Heard: "${spokenText}"`);
        setTimeout(() => setVoiceNotice(''), 3500);

        // Try to match with preset
        const matched = POPULAR_GLOBAL_LOCATIONS.find(l => 
          l.name.toLowerCase().includes(spokenText.toLowerCase()) ||
          spokenText.toLowerCase().includes(l.name.toLowerCase().split(',')[0])
        );
        if (matched) {
          setSelectedLoc(matched);
          fetchRealities(matched);
          speakText(`Selected ${matched.name}`);
        } else if (apiKey) {
          geocodeAddressList(spokenText, apiKey)
            .then(results => {
              if (results[0]) {
                const newLoc = results[0];
                setSelectedLoc(newLoc);
                fetchRealities(newLoc);
                speakText(`Found and selected: ${newLoc.name}`);
              }
            })
            .catch(err => console.warn("Voice search geocode error:", err));
        }
      };

      recognition.onerror = () => {
        setIsListeningVoice(false);
        setVoiceNotice("Could not hear clearly. Please tap the map directly.");
        setTimeout(() => setVoiceNotice(''), 4000);
      };

      recognition.onend = () => {
        setIsListeningVoice(false);
      };

      recognition.start();
    } catch (err) {
      setIsListeningVoice(false);
      setVoiceNotice("Microphone permission needed.");
      setTimeout(() => setVoiceNotice(''), 4000);
    }
  };

  // Device GPS automatic location with full reverse geocoding to prevent using coordinate numbers
  const handleDeviceGPS = () => {
    if (!navigator.geolocation) {
      setGeoError("Geolocation is not supported by your browser.");
      return;
    }
    setIsLocating(true);
    setGeoError("");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        
        let foundName = 'My Local Community';
        let country = 'Global';
        let currency = '$';
        let currencyCode = 'USD';
        let flag = '📍';

        // Check closest popular location or reverse geocode
        let closest = POPULAR_GLOBAL_LOCATIONS[0];
        let minDist = Infinity;
        POPULAR_GLOBAL_LOCATIONS.forEach(p => {
          const d = Math.pow(p.lat - lat, 2) + Math.pow(p.lng - lng, 2);
          if (d < minDist) {
            minDist = d;
            closest = p;
          }
        });

        if (minDist < 0.2) {
          foundName = closest.name;
          country = closest.country;
          currency = closest.currency;
          currencyCode = closest.currencyCode || 'USD';
          flag = closest.flag || '📍';
        } else {
          try {
            const resolved = await reverseGeocodeCoords(lat, lng, apiKey);
            if (resolved) {
              foundName = resolved.name;
              country = resolved.country;
              currency = resolved.currency;
              currencyCode = resolved.currencyCode || 'USD';
              flag = resolved.flag || '📍';
            }
          } catch (err) {
            console.warn("Reverse geocode in GPS failed:", err);
            foundName = closest.name;
            country = closest.country;
            currency = closest.currency;
            currencyCode = closest.currencyCode || 'USD';
            flag = closest.flag || '📍';
          }
        }

        const newLoc: GlobalLocation = {
          name: foundName,
          lat,
          lng,
          country,
          currency,
          currencyCode,
          flag
        };
        setSelectedLoc(newLoc);
        await fetchRealities(newLoc);
        setIsLocating(false);
        speakText(`GPS found your town: ${foundName.split(',')[0]}`);
      },
      () => {
        setIsLocating(false);
        setGeoError("Please allow GPS access or tap on the map to pin.");
      },
      { timeout: 10000 }
    );
  };

  // Reverse Geocoding with Google Geocoding API or fallback
  const handleMapClick = async (e: any) => {
    const lat = e.detail?.latLng?.lat || e.latLng?.lat?.();
    const lng = e.detail?.latLng?.lng || e.latLng?.lng?.();
    if (!lat || !lng) return;

    const roundedLat = Number(lat.toFixed(4));
    const roundedLng = Number(lng.toFixed(4));

    try {
      const resolved = await reverseGeocodeCoords(roundedLat, roundedLng, apiKey);
      if (resolved) {
        setSelectedLoc(resolved);
        fetchRealities(resolved);
        speakText(`Selected ${resolved.name.split(',')[0]} on the map.`);
        return;
      }
    } catch (err) {
      console.warn("Geocoding lookup:", err);
    }

    const genericLoc: GlobalLocation = {
      name: 'Grounded Market City',
      lat: roundedLat,
      lng: roundedLng,
      country: 'Global Location',
      currency: '$',
      currencyCode: 'USD',
      flag: '📍'
    };
    setSelectedLoc(genericLoc);
    fetchRealities(genericLoc);
  };

  const handleApply = () => {
    onSelectLocation(selectedLoc);
    localStorage.setItem('ama_global_location', JSON.stringify(selectedLoc));
    onClose();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="bg-white w-full max-w-4xl max-h-[94vh] rounded-[36px] overflow-hidden flex flex-col shadow-2xl border border-gray-100"
        >
          {/* Header */}
          <div className="p-4 sm:p-6 bg-[#D2E9F9] text-gray-800 flex items-center justify-between shrink-0 border-b border-sky-100 shadow-xs">
            <div className="flex items-center gap-3 text-left">
              <div className="w-12 h-12 rounded-2xl bg-white text-primary flex items-center justify-center text-2xl shadow-sm border border-sky-100">
                🗺️
              </div>
              <div className="text-left">
                <span className="text-[10px] font-black uppercase tracking-widest bg-white text-primary px-2.5 py-0.5 rounded-full border border-sky-200 shadow-2xs">
                  Easy Location Picker
                </span>
                <h2 className="text-lg sm:text-2xl font-serif font-black text-gray-900 mt-0.5">
                  Where Are You Located?
                </h2>
                <p className="text-[11px] text-gray-600 text-left">
                  Pin your town directly on the map, use 1-Tap GPS, or speak your city name
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-white hover:bg-sky-50 text-gray-700 flex items-center justify-center border border-sky-100 cursor-pointer transition-colors shadow-2xs"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Body content */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
            
            {/* Selected Location Banner & Confirm Button - always visible for immediate confirmation */}
            <div className="bg-[#D2E9F9]/40 border border-sky-200/80 rounded-3xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 shadow-sm">
              <div className="space-y-1 text-left">
                <div className="flex items-center gap-2">
                  <span className="text-2xl">{selectedLoc.flag || '📍'}</span>
                  <div className="text-left">
                    <span className="text-[9px] font-black uppercase tracking-wider text-primary bg-white px-2 py-0.5 rounded-md border border-sky-100 shadow-2xs">
                      Selected Town / City
                    </span>
                    <h3 className="text-base sm:text-lg font-serif font-black text-gray-900">
                      {selectedLoc.name}
                    </h3>
                  </div>
                </div>
                <p className="text-xs text-gray-700 font-bold pl-1 text-left">
                  Local Currency: {selectedLoc.currency} ({selectedLoc.currencyCode || 'Local'})
                </p>
              </div>

              <button
                type="button"
                onClick={handleApply}
                className="px-6 py-3 bg-primary hover:bg-primary/90 text-white text-xs font-black uppercase tracking-wider rounded-2xl shadow-lg shadow-primary/20 flex items-center justify-center gap-2 border-none cursor-pointer active:scale-95 transition-all shrink-0"
              >
                <Check className="w-5 h-5" />
                <span>Confirm & Set Location</span>
              </button>
            </div>

            {/* Pure Map Layout with Controls */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Compact 1-Tap GPS Button */}
                <button
                  type="button"
                  onClick={handleDeviceGPS}
                  disabled={isLocating}
                  className="p-3.5 rounded-2xl bg-white hover:bg-[#D2E9F9]/30 border border-sky-100 text-gray-900 flex items-center gap-3 shadow-xs cursor-pointer transition-all active:scale-98 text-left"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center text-lg shrink-0 shadow-xs">
                    {isLocating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crosshair className="w-5 h-5" />}
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-gray-900">
                      {isLocating ? "Locating GPS..." : "🎯 1-Tap GPS Locator"}
                    </h3>
                    <p className="text-[10px] text-gray-500 font-medium mt-0.5">
                      Detect your town with zero typing
                    </p>
                  </div>
                </button>

                {/* Voice Search helper */}
                <button
                  type="button"
                  onClick={handleVoiceSearch}
                  disabled={isListeningVoice}
                  className={`p-3.5 rounded-2xl border flex items-center gap-3 shadow-xs cursor-pointer transition-all active:scale-98 text-left ${
                    isListeningVoice 
                      ? 'bg-sky-50 border-sky-300 text-sky-950'
                      : 'bg-white hover:bg-[#D2E9F9]/30 border-sky-100 text-gray-900'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 shadow-xs ${
                    isListeningVoice ? 'bg-sky-500 text-white' : 'bg-primary text-white'
                  }`}>
                    {isListeningVoice ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                  </div>
                  <div>
                    <h3 className="text-xs font-black">
                      {isListeningVoice ? "Listening Now..." : "🎙️ Speak City Name"}
                    </h3>
                    <p className="text-[10px] text-gray-500 font-medium mt-0.5">
                      Say e.g. "Port Harcourt" or "Nairobi"
                    </p>
                  </div>
                </button>
              </div>

              {voiceNotice && (
                <div className="p-3 bg-primary/10 border border-primary/20 rounded-2xl flex items-center gap-2 text-xs text-primary font-bold text-left">
                  <Volume2 className="w-4 h-4 text-primary shrink-0" />
                  <span>{voiceNotice}</span>
                </div>
              )}

              {geoError && (
                <div className="p-3 bg-sky-50 border border-sky-200 rounded-2xl flex items-center gap-2 text-xs text-sky-900 font-medium text-left">
                  <AlertCircle className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>{geoError}</span>
                </div>
              )}

              {/* Map / Quick City Picker Card */}
              <div className="space-y-2 text-left">
                <p className="text-[10px] font-black uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                  <span>🗺️</span>{' '}
                  <span>{apiKey ? 'Tap anywhere on map to select place' : 'Select your city below or use 1-Tap GPS'}</span>
                </p>
                <div className="h-80 sm:h-[400px] rounded-3xl overflow-hidden border border-gray-200 relative shadow-inner">
                  <PickerGoogleMap
                    apiKey={apiKey}
                    selectedLocation={selectedLoc}
                    center={{ lat: selectedLoc.lat, lng: selectedLoc.lng }}
                    onMapClick={(lat, lng) => handleMapClick({ detail: { latLng: { lat, lng } } })}
                    onPickPreset={(loc) => {
                      setSelectedLoc(loc);
                      fetchRealities(loc);
                    }}
                  />

                  {apiKey && (
                    <div className="absolute top-3 left-3 bg-white/95 backdrop-blur-md px-3 py-1.5 rounded-full border border-white shadow-md text-[10px] font-bold text-gray-700 flex items-center gap-1.5 pointer-events-none">
                      <MapPin className="w-3.5 h-3.5 text-primary" />
                      <span>Tap world map to place a custom marker pin</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
