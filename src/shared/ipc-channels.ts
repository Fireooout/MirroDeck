export const IPC = {
  // Engine
  ENGINE_GET_STATUS: 'engine:get-status',
  ENGINE_CHECK_UPDATE: 'engine:check-update',
  ENGINE_PICK_CUSTOM_DIR: 'engine:pick-custom-dir',

  // Devices & ADB
  DEVICES_LIST: 'devices:list',
  DEVICES_REFRESH: 'devices:refresh',
  DEVICES_SEND_KEY: 'devices:send-key',
  DEVICES_EXPAND_NOTIFICATIONS: 'devices:expand-notifications',
  DEVICES_COLLAPSE_NOTIFICATIONS: 'devices:collapse-notifications',
  DEVICES_ROTATE: 'devices:rotate',
  DEVICES_TOGGLE_SCREEN: 'devices:toggle-screen',
  DEVICES_PUSH_CLIPBOARD: 'devices:push-clipboard',
  DEVICES_LIST_APPS: 'devices:list-apps',

  // Wireless Pairing
  WIRELESS_START_QR: 'wireless:start-qr',
  WIRELESS_STOP_QR: 'wireless:stop-qr',
  WIRELESS_PAIR_CODE: 'wireless:pair-code',
  WIRELESS_CONNECT: 'wireless:connect',
  WIRELESS_DISCONNECT: 'wireless:disconnect',
  WIRELESS_ENABLE_TCPIP: 'wireless:enable-tcpip',
  WIRELESS_REMOVE_SAVED: 'wireless:remove-saved',

  // Scrcpy Sessions & Recording
  SESSIONS_LIST: 'sessions:list',
  SESSIONS_START_MIRROR: 'sessions:start-mirror',
  SESSIONS_START_VIRTUAL_APP: 'sessions:start-virtual-app',
  SESSIONS_STOP: 'sessions:stop',
  SESSIONS_STOP_ALL: 'sessions:stop-all',
  SESSIONS_TOGGLE_TOP: 'sessions:toggle-top',
  SESSIONS_TOGGLE_SCREEN_OFF: 'sessions:toggle-screen-off',
  SESSIONS_TOGGLE_FULLSCREEN: 'sessions:toggle-fullscreen',
  SESSIONS_ROTATE_VIEW: 'sessions:rotate-view',
  SESSIONS_ROTATE_DEVICE: 'sessions:rotate-device',
  SESSIONS_START_RECORDING: 'sessions:start-recording',
  SESSIONS_STOP_RECORDING: 'sessions:stop-recording',

  // File Manager
  FILES_LIST: 'files:list',
  FILES_PICK_AND_PUSH: 'files:pick-and-push',
  FILES_PUSH_PATHS: 'files:push-paths',
  FILES_PULL: 'files:pull',
  FILES_PULL_ENTRIES: 'files:pull-entries',
  FILES_MKDIR: 'files:mkdir',
  FILES_RENAME: 'files:rename',
  FILES_DELETE: 'files:delete',
  FILES_DELETE_ENTRIES: 'files:delete-entries',
  FILES_INSTALL_APKS: 'files:install-apks',
  FILES_PICK_AND_INSTALL_APKS: 'files:pick-and-install-apks',

  // Media Gallery
  MEDIA_LIST: 'media:list',
  MEDIA_CAPTURE_SCREENSHOT: 'media:capture-screenshot',
  MEDIA_COPY_SCREENSHOT: 'media:copy-screenshot',
  MEDIA_OPEN: 'media:open',
  MEDIA_REVEAL: 'media:reveal',
  MEDIA_DELETE: 'media:delete',
  MEDIA_OPEN_FOLDER: 'media:open-folder',
  MEDIA_PICK_FOLDER: 'media:pick-folder',

  // Settings
  SETTINGS_GET: 'settings:get',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_UPDATE_DEVICE_OVERRIDE: 'settings:update-device-override',
  SETTINGS_TOGGLE_FAVORITE_APP: 'settings:toggle-favorite-app',

  // Window & Dock Controls
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',
  WINDOW_IS_MAXIMIZED: 'window:is-maximized',
  DOCK_GET_CONTEXT: 'dock:get-context',
  DOCK_SET_COLLAPSED: 'dock:set-collapsed',
  DOCK_SET_VISIBLE: 'dock:set-visible',
  DOCK_HIDE_TEMP: 'dock:hide-temp',
  DOCK_BEGIN_MANIPULATION: 'dock:begin-manipulation',
  APP_OPEN_EXTERNAL: 'app:open-external',

  // Push Events (Main -> Renderer)
  EVT_DEVICES_CHANGED: 'evt:devices-changed',
  EVT_SESSIONS_CHANGED: 'evt:sessions-changed',
  EVT_WIRELESS_STATE: 'evt:wireless-state',
  EVT_TRANSFER_PROGRESS: 'evt:transfer-progress',
  EVT_MEDIA_CHANGED: 'evt:media-changed',
  EVT_SETTINGS_CHANGED: 'evt:settings-changed',
  EVT_MAXIMIZED_CHANGED: 'evt:maximized-changed',
  EVT_TOAST: 'evt:toast'
} as const
