import type { Place, Result } from './circuit';

/** Every word shown or spoken. Tamil and Hindi are first drafts: a native speaker must check them. */
type Words = Record<'voice' | 'name' | 'title' | 'play' | 'safety' | 'power' | 'press' | 'next' | 'retry' | 'all' | 'again' | 'look' | 'back' | 'say' | 'mute' | 'red' | 'black' | 'green' | 'thin' | 'hole' | 'switch', string>
  & { places: Record<Place, string>; jobs: Record<Place, string>; bad: Record<Exclude<Result, 'win'>, [string, string]> };
export type Lang = 'ta' | 'hi' | 'en';
export const WORDS: Record<Lang, Words> = {
  en: {
    voice: 'en-IN', name: 'A', title: 'Current!', play: 'Play', safety: 'Only a game. Never touch real wires.', power: 'Power', press: 'Press the switch!', next: 'Next', retry: 'Try again', all: 'The whole street has power!', again: 'New night', look: 'New lungi!',
    back: 'Back', say: 'Say it again', mute: 'Sound', red: 'Red plug', black: 'Black plug', green: 'Green plug', thin: 'Thin red plug', hole: 'hole', switch: 'Switch',
    places: { bulb: 'Big bulb', fan: 'Fan', tv: 'Cricket TV', street: 'Street light', wash: 'Washing machine', lights: 'Festival stars', sound: 'Sound system', pump: 'Water pump', cooler: 'AC', wheel: 'Giant wheel' },
    jobs: { bulb: 'Drag the red plug to the red hole.', fan: 'Red to red. Black to black.', tv: 'Look out! The holes moved.', street: 'First the switch, then the light.', wash: 'Green too! It saves you.', lights: 'Join both stars together.', sound: 'Big sound needs the thick wire.', pump: 'Switch first. And green too.', cooler: 'Thick wire. And green.', wheel: 'The big one! Remember it all?' },
    bad: { dark: ['Nothing!', 'The power is not reaching it.'], boom: ['Boom!', 'Red and black got joined together.'], trip: ['Trip!', 'Power ran into the green wire.'], zap: ['Zap!', 'The metal body has power. Green goes to green.'], burn: ['Too hot!', 'The thin wire burned. Use the thick one.'], swap: ['Wrong way!', 'It works, but it can shock you. Red to red.'], stuck: ['Stuck on!', 'The switch does nothing. Go through it first.'] },
  },
  ta: {
    voice: 'ta-IN', name: 'அ', title: 'கரண்ட்!', play: 'விளையாடு', safety: 'இது விளையாட்டு. நிஜ வயரைத் தொடாதீங்க.', power: 'பவர்', press: 'சுவிட்சை அழுத்து!', next: 'அடுத்து', retry: 'மறுபடியும்', all: 'தெரு முழுக்க கரண்ட் வந்துடுச்சு!', again: 'புது இரவு', look: 'புது லுங்கி!',
    back: 'பின்னால்', say: 'மீண்டும் சொல்', mute: 'சத்தம்', red: 'சிவப்பு பிளக்', black: 'கருப்பு பிளக்', green: 'பச்சை பிளக்', thin: 'மெல்லிய சிவப்பு பிளக்', hole: 'ஓட்டை', switch: 'சுவிட்ச்',
    places: { bulb: 'பெரிய பல்ப்', fan: 'ஃபேன்', tv: 'கிரிக்கெட் டிவி', street: 'தெரு விளக்கு', wash: 'வாஷிங் மெஷின்', lights: 'திருவிழா', sound: 'சவுண்ட் சிஸ்டம்', pump: 'தண்ணீர் பம்ப்', cooler: 'ஏசி', wheel: 'ராட்டினம்' },
    jobs: { bulb: 'சிவப்பை சிவப்பு ஓட்டைக்கு இழு.', fan: 'சிவப்புக்கு சிவப்பு. கருப்புக்கு கருப்பு.', tv: 'கவனம்! ஓட்டை இடம் மாறிடுச்சு.', street: 'முதலில் சுவிட்ச், பிறகு விளக்கு.', wash: 'பச்சையும் கண்டிப்பா வேணும்!', lights: 'இரண்டு நட்சத்திரத்தையும் சேர்.', sound: 'பெரிய சத்தத்துக்கு தடி வயர்.', pump: 'முதலில் சுவிட்ச். பச்சையும் வேணும்.', cooler: 'தடி வயர். கூடவே பச்சை.', wheel: 'பெரிய வேலை! ரெடியா?' },
    bad: { dark: ['ஒண்ணும் இல்லை!', 'கரண்ட் அங்கே போகவில்லை.'], boom: ['டமால்!', 'சிவப்பும் கருப்பும் ஒட்டிக்கொண்டன.'], trip: ['ட்ரிப்!', 'பச்சை வயரில் கரண்ட் போய்விட்டது.'], zap: ['ஷாக்!', 'இரும்பு உடம்பில் கரண்ட். பச்சைக்கு பச்சை.'], burn: ['ரொம்ப சூடு!', 'மெல்லிய வயர் எரிந்தது. தடி வயரைப் போடு.'], swap: ['தலைகீழ்!', 'ஓடும், ஆனால் ஷாக் அடிக்கும். சிவப்புக்கு சிவப்பு.'], stuck: ['அணையவில்லை!', 'சுவிட்ச் வேலை செய்யவில்லை. முதலில் அதன் வழியாகப் போ.'] },
  },
  hi: {
    voice: 'hi-IN', name: 'अ', title: 'करंट!', play: 'खेलो', safety: 'यह सिर्फ़ खेल है। असली तार कभी न छुएँ।', power: 'पावर', press: 'स्विच दबाओ!', next: 'आगे', retry: 'फिर से', all: 'पूरी गली में बिजली आ गई!', again: 'नई रात', look: 'नई लुंगी!',
    back: 'पीछे', say: 'फिर से बोलो', mute: 'आवाज़', red: 'लाल प्लग', black: 'काला प्लग', green: 'हरा प्लग', thin: 'पतला लाल प्लग', hole: 'छेद', switch: 'स्विच',
    places: { bulb: 'बड़ा बल्ब', fan: 'पंखा', tv: 'क्रिकेट टीवी', street: 'गली की बत्ती', wash: 'वॉशिंग मशीन', lights: 'त्योहार के सितारे', sound: 'साउंड सिस्टम', pump: 'पानी का पंप', cooler: 'एसी', wheel: 'बड़ा झूला' },
    jobs: { bulb: 'लाल प्लग को लाल छेद तक खींचो।', fan: 'लाल में लाल। काले में काला।', tv: 'ध्यान से! छेदों की जगह बदल गई।', street: 'करंट पहले स्विच से होकर जाए।', wash: 'हरा भी लगाओ। वह बचाता है।', lights: 'दोनों सितारों को जोड़ो।', sound: 'बड़ी आवाज़ को मोटा तार चाहिए।', pump: 'पहले स्विच। और हरा मत भूलो।', cooler: 'मोटा तार। और हरा भी।', wheel: 'सबसे बड़ा! जो सीखा है सब लगाओ।' },
    bad: { dark: ['कुछ नहीं!', 'करंट वहाँ नहीं पहुँचा।'], boom: ['धड़ाम!', 'लाल और काला आपस में जुड़ गए।'], trip: ['ट्रिप!', 'हरे तार में करंट चला गया।'], zap: ['झटका!', 'लोहे की बॉडी में करंट है। हरे में हरा।'], burn: ['बहुत गरम!', 'पतला तार जल गया। मोटा लगाओ।'], swap: ['उल्टा!', 'चलेगा, पर झटका दे सकता है। लाल में लाल।'], stuck: ['बंद नहीं होता!', 'स्विच बेकार है। पहले उससे होकर जाओ।'] },
  },
};
