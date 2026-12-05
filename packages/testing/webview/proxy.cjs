// The CLI gives each page a loopback HTTP or SOCKS gateway that already knows
// the upstream proxy and its credentials. Configure only this page's engine.
const koffi = require('koffi');

function configureMac(window, url) {
  const objc = koffi.load('/usr/lib/libobjc.A.dylib');
  const cls = objc.func('void *objc_getClass(const char *)');
  const sel = objc.func('void *sel_registerName(const char *)');
  const send = (result, ...args) => objc.func('objc_msgSend', result, ['void *', 'void *', ...args]);
  const get = send('void *');
  const withObject = send('void *', 'void *');
  const isKind = send('bool', 'void *');
  const count = send('unsigned long');
  const at = send('void *', 'unsigned long');
  function findWebView(view) {
    if (isKind(view, sel('isKindOfClass:'), cls('WKWebView'))) return view;
    const children = get(view, sel('subviews'));
    for (let index = 0; index < count(children, sel('count')); index++) {
      const match = findWebView(at(children, sel('objectAtIndex:'), index));
      if (match) return match;
    }
  }
  const root = get(get(window.getNativeHandle(), sel('window')), sel('contentView'));
  const view = findWebView(root);
  if (!view) throw new Error('WKWebView is missing from its window');
  const store = get(get(view, sel('configuration')), sel('websiteDataStore'));
  if (!isKind(store, sel('respondsToSelector:'), sel('setProxyConfigurations:'))) {
    throw new Error('WebView proxy configuration requires macOS 14 or later');
  }
  const network = koffi.load('/System/Library/Frameworks/Network.framework/Network');
  const endpoint = network.func('void *nw_endpoint_create_host(const char *, const char *)')(
    url.hostname,
    url.port,
  );
  const config =
    url.protocol === 'socks5:'
      ? network.func('void *nw_proxy_config_create_socksv5(void *)')(endpoint)
      : network.func('void *nw_proxy_config_create_http_connect(void *, void *)')(endpoint, null);
  const release = network.func('void nw_release(void *)');
  try {
    network.func('void nw_proxy_config_set_failover_allowed(void *, bool)')(config, false);
    send('void', 'void *')(
      store,
      sel('setProxyConfigurations:'),
      withObject(cls('NSArray'), sel('arrayWithObject:'), config),
    );
  } finally {
    release(config);
    release(endpoint);
  }
}

function configureLinux(url) {
  const gtk = koffi.load('libgtk-3.so.0');
  const webkit = koffi.load('libwebkit2gtk-4.1.so.0');
  const gobject = koffi.load('libgobject-2.0.so.0');
  const glib = koffi.load('libglib-2.0.so.0');
  const isA = gobject.func('int g_type_check_instance_is_a(void *, uintptr_t)');
  const windowList = gtk.func('void *gtk_window_list_toplevels()');
  const children = gtk.func('void *gtk_container_get_children(void *)');
  const containerType = gtk.func('uintptr_t gtk_container_get_type()')();
  const viewType = webkit.func('uintptr_t webkit_web_view_get_type()')();
  const free = glib.func('void g_list_free(void *)');
  function findWebView(list) {
    try {
      for (let node = list; node; node = koffi.decode(node, koffi.sizeof('void *'), 'void *')) {
        const widget = koffi.decode(node, 'void *');
        if (isA(widget, viewType)) return widget;
        if (isA(widget, containerType)) {
          const match = findWebView(children(widget));
          if (match) return match;
        }
      }
    } finally {
      free(list);
    }
  }
  const view = findWebView(windowList());
  if (!view) throw new Error('WebKitGTK view is missing from its window');
  const manager = webkit.func('void *webkit_web_view_get_website_data_manager(void *)')(view);
  const settings = webkit.func('void *webkit_network_proxy_settings_new(const char *, void *)')(
    url.href,
    null,
  );
  try {
    // WEBKIT_NETWORK_PROXY_MODE_CUSTOM
    webkit.func('void webkit_website_data_manager_set_network_proxy_settings(void *, int, void *)')(
      manager,
      2,
      settings,
    );
  } finally {
    webkit.func('void webkit_network_proxy_settings_free(void *)')(settings);
  }
}

exports.configureProxy = (window, url) => {
  if (process.platform === 'darwin') configureMac(window, url);
  if (process.platform === 'linux') configureLinux(url);
};
