/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_APPLICATION_API_BASE_URL?: string;
  readonly VITE_MQTT_WS_URL?: string;
  readonly VITE_TWIN_STATE_API_URL?: string;
  readonly VITE_ML_API_URL?: string;
}
