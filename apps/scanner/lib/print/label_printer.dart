import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';

import '../api/generated/export.dart';

/// Where the label printer is on the network.
///
/// A thermal printer with Ethernet listens for raw print data on port 9100
/// (JetDirect / "raw TCP"), so printing is opening a socket and writing the
/// label's ZPL into it — no driver, no spooler, no protocol on top. The server
/// renders the label and never talks to the printer itself: it usually runs
/// somewhere the warehouse network cannot be reached from, while this device
/// is on that network.
class LabelPrinterConfig {
  const LabelPrinterConfig({
    required this.host,
    this.port = defaultPort,
    this.dpmm = defaultDpmm,
  });

  static const defaultPort = 9100;

  /// The print head's dots per millimetre: 8 (203 dpi) or 12 (300 dpi). The
  /// server draws the label for it. 300 dpi unless set, since that is the
  /// PC42E-T in use.
  static const defaultDpmm = 12;
  static const resolutions = [8, 12];

  final String host;
  final int port;
  final int dpmm;

  LabelPrinterConfig withDpmm(int dpmm) =>
      LabelPrinterConfig(host: host, port: port, dpmm: dpmm);

  /// The print head's width in dots: the PC42E-T's 1280 at 300 dpi (as its
  /// web page reports) and 832 (104 mm) at 203 dpi.
  int get headDots => dpmm == 12 ? 1280 : 832;

  /// `host` or `host:port`, as typed into Settings. Null when there is no host.
  static LabelPrinterConfig? parse(String input) {
    final trimmed = input.trim();
    if (trimmed.isEmpty) return null;
    final colon = trimmed.lastIndexOf(':');
    // A bare IPv6 address has colons of its own and no port.
    if (colon > 0 && trimmed.indexOf(':') == colon) {
      final port = int.tryParse(trimmed.substring(colon + 1));
      if (port == null || port <= 0 || port > 65535) return null;
      return LabelPrinterConfig(host: trimmed.substring(0, colon), port: port);
    }
    return LabelPrinterConfig(host: trimmed);
  }

  @override
  String toString() => port == defaultPort ? host : '$host:$port';
}

/// Why a print did not go out.
class LabelPrintException implements Exception {
  const LabelPrintException(this.kind, [this.detail]);

  final LabelPrintFailure kind;
  final String? detail;

  @override
  String toString() => detail == null ? kind.name : '${kind.name}: $detail';
}

enum LabelPrintFailure { unreachable, timeout }

/// Writes [zpl] to the printer and closes the connection.
///
/// The printer acknowledges nothing over a raw port: a written and flushed
/// socket is as much confirmation as there is. Out of paper or an open lid
/// shows on the printer, not here.
Future<void> sendToPrinter(
  LabelPrinterConfig printer,
  String zpl, {
  Duration timeout = const Duration(seconds: 5),
}) async {
  Socket? socket;
  try {
    socket = await Socket.connect(printer.host, printer.port, timeout: timeout);
    socket.add(utf8.encode(centredOnHead(zpl, printer.headDots)));
    await socket.flush().timeout(timeout);
  } on SocketException catch (e) {
    throw LabelPrintException(
      LabelPrintFailure.unreachable,
      e.osError?.message ?? e.message,
    );
  } on TimeoutException catch (_) {
    throw const LabelPrintException(LabelPrintFailure.timeout);
  } finally {
    await socket?.close().timeout(timeout, onTimeout: () => socket?.destroy());
  }
}

/// [zpl] as the server sends it — each label as wide as the label (`^PW`),
/// homed at its left edge — set across the whole print head and moved in by
/// half the difference, where the roll sits.
///
/// The PC42E-T guides its roll to the middle of the head, and with the full
/// head width (`^PW` = [headDots]) it counts x from the head's first dot: a
/// 76 mm label lay at 15.5–91.1 mm of its 107 mm head, measured with a ruler
/// label. Given a narrower `^PW` it puts the image somewhere of its own, and
/// the small label came out 6–9 mm off centre with its code cut. So the
/// server's ZPL stays label-sized — the previews draw it as it is — and the
/// printer's half is done here, where the printer is known.
///
/// A label at least as wide as the head, and ZPL without `^PW` (`~JC`), go
/// out unchanged.
String centredOnHead(String zpl, int headDots) {
  final width = RegExp(r'\^PW(\d+)');
  return zpl
      .split('^XZ')
      .map((label) {
        final match = width.firstMatch(label);
        if (match == null) return label;
        final labelDots = int.parse(match.group(1)!);
        if (labelDots >= headDots) return label;
        final inset = (headDots - labelDots) ~/ 2;
        return label
            .replaceFirst(width, '^PW$headDots')
            .replaceFirst(RegExp(r'\^LH0,0'), '^LH$inset,0');
      })
      .join('^XZ');
}

/// A label that proves the connection and shows the printer's alignment: a
/// frame along the edges of a 100×150 mm label and a line of text, in the
/// printer's dots ([dpmm] per millimetre). Not localised — it is read once by
/// whoever set the printer up.
String testLabelZpl(int dpmm) {
  int d(num layoutDots) => (layoutDots * dpmm / 8).round();
  return '^XA^CI28^PW${d(800)}^LL${d(1200)}^LH0,0'
      '^FO${d(16)},${d(16)}^GB${d(768)},${d(1168)},${d(4)}^FS'
      '^FO${d(60)},${d(80)}^A0N,${d(60)},${d(60)}^FDTechnikpool^FS'
      '^FO${d(60)},${d(160)}^A0N,${d(36)},${d(36)}^FDTestdruck / Test print^FS'
      '^FO${d(60)},${d(220)}^BXN,${d(12)},200^FDTECHNIKPOOL-TEST^FS'
      '^XZ';
}

/// Has the printer measure the roll that is in it: it feeds a few labels
/// and learns where each one ends from the gaps between them. Needed after
/// changing to a roll of another size — until then it advances by the old
/// label's length and runs blank labels out after every print. `~JC` is
/// ZPL's auto-calibrate, which ZSim honours.
const calibrateZpl = '~JC';

/// One label of [label] (a long one prints on several) rendered by Labelary's
/// online service, as the printer would print it. Sends the label's text to api.labelary.com, which is what the
/// preview is.
Future<Uint8List> labelaryPreview(CaseLabel label, {int index = 0, Dio? dio}) async {
  final client = dio ?? Dio();
  // The API takes the label size in inches only.
  String inches(num mm) => (mm / 25.4).toStringAsFixed(4);
  final url =
      'https://api.labelary.com/v1/printers/${label.dpmm}dpmm/labels/'
      '${inches(label.widthMm)}x${inches(label.heightMm)}/$index/';
  final response = await client.post<List<int>>(
    url,
    data: label.zpl,
    options: Options(
      contentType: 'application/x-www-form-urlencoded',
      headers: {'Accept': 'image/png'},
      responseType: ResponseType.bytes,
      sendTimeout: const Duration(seconds: 10),
      receiveTimeout: const Duration(seconds: 15),
    ),
  );
  return Uint8List.fromList(response.data ?? const []);
}
