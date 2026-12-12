import 'package:flutter_tts/flutter_tts.dart';

import 'models.dart';

/// On-device TTS. Voice is off until the rider enables it in Settings.
class VoiceGuidance {
  VoiceGuidance({FlutterTts? tts}) : _tts = tts ?? FlutterTts();
  final FlutterTts _tts;
  final _spoken = <String>{};

  Future<void> configure(NavSettings settings) async {
    await _tts.setLanguage(settings.voiceLanguage);
    await _tts.setVolume(settings.voiceMuted ? 0 : settings.voiceVolume);
    await _tts.setSpeechRate(settings.speechRate);
    await _tts.setIosAudioCategory(IosTextToSpeechAudioCategory.playback, [
      IosTextToSpeechAudioCategoryOptions.mixWithOthers,
      IosTextToSpeechAudioCategoryOptions.duckOthers,
    ]);
  }

  Future<void> stop() => _tts.stop();

  void reset() => _spoken.clear();

  Future<void> speak(String text, NavSettings settings, {String? key}) async {
    if (!settings.voiceEnabled || settings.voiceMuted || text.trim().isEmpty) return;
    if (key != null) {
      if (_spoken.contains(key)) return;
      _spoken.add(key);
    }
    await configure(settings);
    await _tts.speak(text);
  }

  String promptFor(ManeuverType type, NavSettings settings) {
    final hindi = settings.voiceLanguage.startsWith('hi');
    return switch (type) {
      ManeuverType.left || ManeuverType.slightLeft || ManeuverType.sharpLeft => hindi ? 'बाएँ मुड़ें' : 'Turn left',
      ManeuverType.right || ManeuverType.slightRight || ManeuverType.sharpRight => hindi ? 'दाएँ मुड़ें' : 'Turn right',
      ManeuverType.uturn => hindi ? 'यू-टर्न लें' : 'Make a U-turn',
      ManeuverType.roundabout => hindi ? 'गोल चक्कर लें' : 'Enter the roundabout',
      ManeuverType.arrive => hindi ? 'गंतव्य आगे है' : 'Destination ahead',
      _ => hindi ? 'सीधे चलें' : 'Continue straight',
    };
  }

  String reroutePrompt(NavSettings settings) => settings.voiceLanguage.startsWith('hi') ? 'नया मार्ग निकाला जा रहा है' : 'Rerouting';

  String arrivedPrompt(NavSettings settings) => settings.voiceLanguage.startsWith('hi') ? 'आप पहुँच गए' : 'You have arrived';
}
