import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:webview_flutter/webview_flutter.dart';

const _prefKey = 'server_url';
const _appName = 'ابو عمر لإدارة الأعمال';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const SahlApp());
}

class SahlApp extends StatelessWidget {
  const SahlApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: _appName,
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: const Color(0xFF12A154),
      ),
      builder: (context, child) =>
          Directionality(textDirection: TextDirection.rtl, child: child!),
      home: const Bootstrap(),
    );
  }
}

/// يحدد هل نعرض شاشة إعداد عنوان الخادم أم البرنامج نفسه.
class Bootstrap extends StatefulWidget {
  const Bootstrap({super.key});

  @override
  State<Bootstrap> createState() => _BootstrapState();
}

class _BootstrapState extends State<Bootstrap> {
  String? _url;
  bool _loading = true;
  bool _editing = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    setState(() {
      _url = prefs.getString(_prefKey);
      _loading = false;
    });
  }

  Future<void> _save(String url) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefKey, url);
    if (!mounted) return;
    setState(() {
      _url = url;
      _editing = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (_url == null || _editing) {
      return SetupScreen(
        initial: _url,
        onSaved: _save,
        onCancel: _url == null ? null : () => setState(() => _editing = false),
      );
    }
    return WebShell(
      key: ValueKey(_url),
      url: _url!,
      onChangeServer: () => setState(() => _editing = true),
    );
  }
}

String? normalizeUrl(String raw) {
  var v = raw.trim();
  if (v.isEmpty) return null;
  if (!v.startsWith('http://') && !v.startsWith('https://')) {
    v = 'http://$v';
  }
  while (v.endsWith('/')) {
    v = v.substring(0, v.length - 1);
  }
  final uri = Uri.tryParse(v);
  if (uri == null || uri.host.isEmpty) return null;
  return v;
}

Future<bool> pingServer(String url) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 6);
  try {
    final req = await client
        .getUrl(Uri.parse('$url/api/health'))
        .timeout(const Duration(seconds: 8));
    final res = await req.close().timeout(const Duration(seconds: 8));
    await res.drain<void>();
    return res.statusCode == 200;
  } catch (_) {
    return false;
  } finally {
    client.close(force: true);
  }
}

class SetupScreen extends StatefulWidget {
  const SetupScreen({
    super.key,
    required this.onSaved,
    this.initial,
    this.onCancel,
  });

  final String? initial;
  final Future<void> Function(String url) onSaved;
  final VoidCallback? onCancel;

  @override
  State<SetupScreen> createState() => _SetupScreenState();
}

class _SetupScreenState extends State<SetupScreen> {
  late final TextEditingController _ctrl;
  bool _busy = false;
  String? _error;
  String? _pendingUrl;

  @override
  void initState() {
    super.initState();
    _ctrl = TextEditingController(text: widget.initial ?? '');
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  Future<void> _connect() async {
    final url = normalizeUrl(_ctrl.text);
    if (url == null) {
      setState(() {
        _error = 'اكتب العنوان بشكل صحيح، مثال: 192.168.1.10:43120';
        _pendingUrl = null;
      });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _pendingUrl = null;
    });
    final ok = await pingServer(url);
    if (!mounted) return;
    if (ok) {
      await widget.onSaved(url);
    } else {
      setState(() {
        _busy = false;
        _pendingUrl = url;
        _error =
            'تعذر الوصول للبرنامج على هذا العنوان.\nتأكد أن البرنامج مفتوح على الكمبيوتر وأن الموبايل على نفس شبكة الواي فاي.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Image.asset('assets/icon.png', height: 96),
                  const SizedBox(height: 16),
                  const Text(
                    _appName,
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'اكتب عنوان البرنامج المفتوح على الكمبيوتر.\nتجده في عنوان نافذة البرنامج على الكمبيوتر بجانب كلمة "عنوان الموبايل".',
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 20),
                  TextField(
                    controller: _ctrl,
                    keyboardType: TextInputType.url,
                    textDirection: TextDirection.ltr,
                    autocorrect: false,
                    enabled: !_busy,
                    decoration: const InputDecoration(
                      border: OutlineInputBorder(),
                      labelText: 'عنوان الخادم',
                      hintText: '192.168.1.10:43120',
                    ),
                    onSubmitted: (_) => _connect(),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _error!,
                      style: TextStyle(color: Theme.of(context).colorScheme.error),
                    ),
                  ],
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: _busy ? null : _connect,
                    child: _busy
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Text('اتصال'),
                  ),
                  if (_pendingUrl != null)
                    TextButton(
                      onPressed: _busy ? null : () => widget.onSaved(_pendingUrl!),
                      child: const Text('حفظ العنوان بدون فحص'),
                    ),
                  if (widget.onCancel != null)
                    TextButton(
                      onPressed: _busy ? null : widget.onCancel,
                      child: const Text('رجوع'),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class WebShell extends StatefulWidget {
  const WebShell({super.key, required this.url, required this.onChangeServer});

  final String url;
  final VoidCallback onChangeServer;

  @override
  State<WebShell> createState() => _WebShellState();
}

class _WebShellState extends State<WebShell> {
  late final WebViewController _controller;
  int _progress = 0;
  bool _failed = false;
  String _errorText = '';

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFFF3F4F6))
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageStarted: (_) {
            if (mounted) setState(() => _failed = false);
          },
          onProgress: (p) {
            if (mounted) setState(() => _progress = p);
          },
          onWebResourceError: (e) {
            if (e.isForMainFrame != false && mounted) {
              setState(() {
                _failed = true;
                _errorText = e.description;
              });
            }
          },
        ),
      )
      ..loadRequest(Uri.parse(widget.url));
  }

  void _retry() {
    setState(() => _failed = false);
    _controller.loadRequest(Uri.parse(widget.url));
  }

  void _openMenu() {
    showModalBottomSheet<void>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: TextDirection.rtl,
        child: SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(Icons.refresh),
                title: const Text('إعادة تحميل'),
                onTap: () {
                  Navigator.pop(ctx);
                  _retry();
                },
              ),
              ListTile(
                leading: const Icon(Icons.dns_outlined),
                title: const Text('تغيير عنوان الخادم'),
                subtitle: Text(
                  widget.url,
                  textDirection: TextDirection.ltr,
                  textAlign: TextAlign.right,
                ),
                onTap: () {
                  Navigator.pop(ctx);
                  widget.onChangeServer();
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) async {
        if (didPop) return;
        if (await _controller.canGoBack()) {
          await _controller.goBack();
        } else {
          SystemNavigator.pop();
        }
      },
      child: Scaffold(
        body: SafeArea(
          child: Stack(
            children: [
              WebViewWidget(controller: _controller),
              if (_progress < 100 && !_failed)
                const Positioned(
                  top: 0,
                  left: 0,
                  right: 0,
                  child: LinearProgressIndicator(minHeight: 3),
                ),
              if (_failed)
                Positioned.fill(
                  child: Container(
                    color: Theme.of(context).colorScheme.surface,
                    padding: const EdgeInsets.all(24),
                    child: Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.wifi_off, size: 56),
                          const SizedBox(height: 12),
                          const Text(
                            'تعذر الاتصال بالبرنامج',
                            style: TextStyle(
                                fontSize: 20, fontWeight: FontWeight.bold),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            widget.url,
                            textDirection: TextDirection.ltr,
                          ),
                          const SizedBox(height: 4),
                          Text(
                            _errorText,
                            textAlign: TextAlign.center,
                            textDirection: TextDirection.ltr,
                          ),
                          const SizedBox(height: 20),
                          FilledButton(
                            onPressed: _retry,
                            child: const Text('إعادة المحاولة'),
                          ),
                          TextButton(
                            onPressed: widget.onChangeServer,
                            child: const Text('تغيير عنوان الخادم'),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              // زر صغير شبه شفاف لفتح القائمة (إعادة تحميل / تغيير الخادم)
              Positioned(
                bottom: 4,
                left: 4,
                child: Opacity(
                  opacity: 0.35,
                  child: IconButton(
                    iconSize: 20,
                    visualDensity: VisualDensity.compact,
                    icon: const Icon(Icons.more_vert),
                    onPressed: _openMenu,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
