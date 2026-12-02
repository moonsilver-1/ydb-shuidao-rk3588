import 'dart:async';
import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../services/api_service.dart';

class BoardLiveResult extends StatefulWidget {
  const BoardLiveResult({super.key});

  @override
  State<BoardLiveResult> createState() => _BoardLiveResultState();
}

class _BoardLiveResultState extends State<BoardLiveResult> with WidgetsBindingObserver {
  http.Client? _client;
  int _generation = 0;
  String _status = '正在连接';
  Map<String, dynamic>? _frame;
  Map<String, dynamic>? _photo;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _connect(++_generation);
  }

  Future<void> _connect(int generation) async {
    while (mounted && generation == _generation) {
      final client = http.Client();
      _client = client;
      try {
        await for (final event in ApiService.liveResults(client)) {
          if (!mounted || generation != _generation) return;
          setState(() {
            _frame = event['state'] == 'live' ? event : null;
            _photo = event['photo'] as Map<String, dynamic>?;
            _status = '已连接';
          });
        }
      } catch (_) {
        // A reconnect gets a fresh snapshot from the board.
      } finally {
        client.close();
        if (identical(client, _client)) _client = null;
      }
      if (!mounted || generation != _generation) return;
      setState(() { _frame = null; _status = '连接中断，正在重连'; });
      await Future<void>.delayed(const Duration(seconds: 2));
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _generation++;
    _client?.close();
    if (state == AppLifecycleState.resumed) {
      setState(() { _frame = null; _status = '正在连接'; });
      _connect(_generation);
    }
  }

  @override
  void dispose() {
    _generation++;
    WidgetsBinding.instance.removeObserver(this);
    _client?.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final photo = _photo;
    final frame = _frame;
    final result = frame?['result'];
    final confidence = result?['top1_confidence'] as num?;
    final elapsed = result?['inference_ms'] as num?;
    final time = frame == null ? null : DateTime.fromMillisecondsSinceEpoch(frame['time_ms'] as int);
    return Card(child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('影像识别结果', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
        const SizedBox(height: 10),
        if (photo != null) ...[
          Text(photo['filename'] as String),
          Text(photo['label'] as String, style: const TextStyle(fontSize: 23)),
          Text('置信度 ${((photo['confidence'] as num) * 100).toStringAsFixed(1)}%'),
          Text('推理耗时 ${photo['inference_ms']} ms'),
          Text('识别时间 ${DateTime.fromMillisecondsSinceEpoch(photo['time_ms'] as int).toString().substring(0, 19)}'),
        ],
        if (frame != null) const Text('实时摄像头'),
        if (result != null || photo == null || _status != '已连接')
          Text(result == null ? (_status == '已连接' ? '等待电脑发送识别结果' : _status) : result['detected'] == true
            ? result['top1_class_cn'] as String : '未检出水稻叶片',
            style: const TextStyle(fontSize: 23, color: Color(0xffa8dda8))),
        if (confidence != null) Text('置信度 ${(confidence * 100).toStringAsFixed(1)}%'),
        if (elapsed != null) Text('推理耗时 $elapsed ms'),
        if (time != null) Text('更新时间 ${time.toLocal().toString().substring(11, 19)}'),
      ]),
    ));
  }
}
