import type { Place, Result } from './circuit';

/** Every word shown or spoken. Tamil and Hindi are first drafts: a native speaker must check them. */
type Words = Record<
  | 'voice'
  | 'name'
  | 'title'
  | 'play'
  | 'safety'
  | 'power'
  | 'press'
  | 'next'
  | 'retry'
  | 'all'
  | 'again'
  | 'back'
  | 'say'
  | 'mute'
  | 'red'
  | 'black'
  | 'green'
  | 'thin'
  | 'hole'
  | 'switch'
  | 'map'
  | 'level'
  | 'night'
  | 'wiring'
  | 'finding'
  | 'settings'
  | 'voices'
  | 'language'
  | 'restart'
  | 'sure'
  | 'yes'
  | 'no'
  | 'locked'
  | 'stars'
  | 'credits'
  | 'sorry',
  string
> & {
  places: Record<Place, string>;
  jobs: Record<Place, string>;
  /** What the customer says is wrong, on a repair job. */ fix: Record<Exclude<Result, 'win'>, string>;
  /** One thing to remember, after a job is done. */ learnt: Record<Place, string>;
  bad: Record<Exclude<Result, 'win'>, [string, string]>;
};
export type Lang = 'ta' | 'hi' | 'en';
export const WORDS: Record<Lang, Words> = {
  en: {
    voice: 'en-IN',
    name: 'A',
    title: 'Current!',
    play: 'Play',
    safety: 'Only a game. Never touch real wires.',
    power: 'Power',
    press: 'Press the switch!',
    next: 'Next',
    retry: 'Try again',
    all: 'The whole village has power!',
    again: 'New night',
    back: 'Back',
    say: 'Say it again',
    mute: 'Sound',
    red: 'Red wire',
    black: 'Black wire',
    green: 'Green wire',
    thin: 'Thin red wire',
    hole: 'terminal',
    switch: 'Switch',
    map: 'Levels',
    level: 'Level',
    night: 'Night',
    wiring: 'Connect the wires',
    finding: 'Find the mistake',
    settings: 'Settings',
    voices: 'Voice',
    language: 'Language',
    restart: 'Start from the beginning',
    sure: 'All your levels and stars will go. Sure?',
    yes: 'Yes',
    no: 'No',
    locked: 'Not open yet',
    stars: 'stars',
    credits: 'Letters: Baloo 2 by Ek Type (OFL). Pictures made in Blender with free objects from Poly Haven (CC0).',
    sorry: 'This phone cannot draw the game. Please update the browser.',
    fix: {
      dark: 'It does not work. Find the mistake.',
      boom: 'It went bang. Find the mistake.',
      trip: 'The main switch keeps falling. Find the mistake.',
      zap: 'It gives a shock. Find the mistake.',
      burn: 'A wire gets hot. Find the mistake.',
      swap: 'It runs, but it gives a shock. Find the mistake.',
      stuck: 'It never turns off. Find the mistake.',
    },
    learnt: {
      bulb: 'Red brings the power.',
      fan: 'It comes by red and goes back by black.',
      tv: 'Look at the letters: L is red, N is black.',
      street: 'The switch always goes on the red wire.',
      wash: 'The green wire protects you from a shock.',
      lights: 'Each star gets its own red and black. Both get full power.',
      sound: 'Big machine, thick wire.',
      pump: 'Switch on red. Green on the metal body.',
      cooler: 'An AC takes a lot of current. It needs the thick wire.',
      wheel: 'Switch, thick wire, green wire. You know it all!',
    },
    places: {
      bulb: 'Big bulb',
      fan: 'Fan',
      tv: 'Cricket TV',
      street: 'Street light',
      wash: 'Washing machine',
      lights: 'Festival stars',
      sound: 'Sound system',
      pump: 'Water pump',
      cooler: 'AC',
      wheel: 'Giant wheel',
    },
    jobs: {
      bulb: 'Drag the red wire to red.',
      fan: 'Red to red. Black to black.',
      tv: 'Careful! Red and black changed places.',
      street: 'First the switch, then the light.',
      wash: 'Green too! It keeps you safe.',
      lights: 'Join both stars together.',
      sound: 'Big sound needs the thick wire.',
      pump: 'Switch first. And green too.',
      cooler: 'Thick wire. And green.',
      wheel: 'The big one! Remember it all?',
    },
    bad: {
      dark: ['Nothing!', 'The power is not reaching it.'],
      boom: ['Boom!', 'Red and black got joined together.'],
      trip: ['Trip!', 'Power ran into the green wire.'],
      zap: ['Zap!', 'The metal body has power. Green goes to green.'],
      burn: ['Too hot!', 'The thin wire burned. Use the thick one.'],
      swap: ['Wrong way!', 'It works, but it can shock you. Red to red.'],
      stuck: ['Stuck on!', 'The switch does nothing. Go through it first.'],
    },
  },
  ta: {
    voice: 'ta-IN',
    name: 'அ',
    title: 'கரண்ட்!',
    play: 'விளையாடு',
    safety: 'இது விளையாட்டு. நிஜ வயரைத் தொடாதீங்க.',
    power: 'பவர்',
    press: 'சுவிட்சை அழுத்து!',
    next: 'அடுத்து',
    retry: 'மறுபடியும்',
    all: 'ஊர் முழுக்க கரண்ட் வந்துடுச்சு!',
    again: 'புது இரவு',
    back: 'பின்னால்',
    say: 'மீண்டும் சொல்',
    mute: 'சத்தம்',
    red: 'சிவப்பு வயர்',
    black: 'கருப்பு வயர்',
    green: 'பச்சை வயர்',
    thin: 'மெல்லிய சிவப்பு வயர்',
    hole: 'டெர்மினல்',
    switch: 'சுவிட்ச்',
    map: 'லெவல்கள்',
    level: 'லெவல்',
    night: 'இரவு',
    wiring: 'வயரை இணை',
    finding: 'தவறைக் கண்டுபிடி',
    settings: 'அமைப்பு',
    voices: 'குரல்',
    language: 'மொழி',
    restart: 'முதலிலிருந்து தொடங்கு',
    sure: 'லெவல்களும் நட்சத்திரங்களும் போய்விடும். சரியா?',
    yes: 'சரி',
    no: 'வேண்டாம்',
    locked: 'இன்னும் திறக்கவில்லை',
    stars: 'நட்சத்திரம்',
    credits: 'எழுத்து: Baloo Thambi 2, Ek Type (OFL). படங்கள்: Blender, Poly Haven (CC0).',
    sorry: 'இந்த போனில் விளையாட்டு வரவில்லை. பிரவுசரை அப்டேட் செய்யுங்கள்.',
    fix: {
      dark: 'வேலை செய்யவில்லை. தவறைக் கண்டுபிடி.',
      boom: 'டமால் என்று வெடித்தது. தவறைக் கண்டுபிடி.',
      trip: 'மெயின் அடிக்கடி விழுகிறது. தவறைக் கண்டுபிடி.',
      zap: 'தொட்டால் ஷாக் அடிக்கிறது. தவறைக் கண்டுபிடி.',
      burn: 'ஒரு வயர் சூடாகிறது. தவறைக் கண்டுபிடி.',
      swap: 'ஓடுகிறது, ஆனால் ஷாக் அடிக்கிறது. தவறைக் கண்டுபிடி.',
      stuck: 'அணையவே இல்லை. தவறைக் கண்டுபிடி.',
    },
    learnt: {
      bulb: 'சிவப்பு வயர் கரண்டைக் கொண்டு வரும்.',
      fan: 'சிவப்பில் வரும், கருப்பில் திரும்பிப் போகும்.',
      tv: 'எழுத்தைப் பார்: L சிவப்பு, N கருப்பு.',
      street: 'சுவிட்ச் எப்போதும் சிவப்பு வயரில்தான்.',
      wash: 'பச்சை வயர் ஷாக்கிலிருந்து காக்கும்.',
      lights: 'ஒவ்வொன்றுக்கும் தனி சிவப்பு, தனி கருப்பு. இரண்டுக்கும் முழு பவர்.',
      sound: 'பெரிய மெஷினுக்கு தடி வயர்.',
      pump: 'சிவப்பில் சுவிட்ச். இரும்பு உடம்புக்கு பச்சை.',
      cooler: 'ஏசி நிறைய கரண்ட் எடுக்கும். தடி வயர் வேண்டும்.',
      wheel: 'சுவிட்ச், தடி வயர், பச்சை வயர். எல்லாம் தெரிந்துவிட்டது!',
    },
    places: {
      bulb: 'பெரிய பல்ப்',
      fan: 'ஃபேன்',
      tv: 'கிரிக்கெட் டிவி',
      street: 'தெரு விளக்கு',
      wash: 'வாஷிங் மெஷின்',
      lights: 'திருவிழா',
      sound: 'சவுண்ட் சிஸ்டம்',
      pump: 'தண்ணீர் பம்ப்',
      cooler: 'ஏசி',
      wheel: 'ராட்டினம்',
    },
    jobs: {
      bulb: 'சிவப்பு வயரை சிவப்புக்கு இழு.',
      fan: 'சிவப்புக்கு சிவப்பு. கருப்புக்கு கருப்பு.',
      tv: 'கவனம்! சிவப்பும் கருப்பும் இடம் மாறிடுச்சு.',
      street: 'முதலில் சுவிட்ச், பிறகு விளக்கு.',
      wash: 'பச்சையும் கண்டிப்பா வேணும்!',
      lights: 'இரண்டு நட்சத்திரத்தையும் சேர்.',
      sound: 'பெரிய சத்தத்துக்கு தடி வயர்.',
      pump: 'முதலில் சுவிட்ச். பச்சையும் வேணும்.',
      cooler: 'தடி வயர். கூடவே பச்சை.',
      wheel: 'பெரிய வேலை! ரெடியா?',
    },
    bad: {
      dark: ['ஒண்ணும் இல்லை!', 'கரண்ட் அங்கே போகவில்லை.'],
      boom: ['டமால்!', 'சிவப்பும் கருப்பும் ஒட்டிக்கொண்டன.'],
      trip: ['ட்ரிப்!', 'பச்சை வயரில் கரண்ட் போய்விட்டது.'],
      zap: ['ஷாக்!', 'இரும்பு உடம்பில் கரண்ட். பச்சைக்கு பச்சை.'],
      burn: ['ரொம்ப சூடு!', 'மெல்லிய வயர் எரிந்தது. தடி வயரைப் போடு.'],
      swap: ['தலைகீழ்!', 'ஓடும், ஆனால் ஷாக் அடிக்கும். சிவப்புக்கு சிவப்பு.'],
      stuck: ['அணையவில்லை!', 'சுவிட்ச் வேலை செய்யவில்லை. முதலில் அதன் வழியாகப் போ.'],
    },
  },
  hi: {
    voice: 'hi-IN',
    name: 'अ',
    title: 'करंट!',
    play: 'खेलो',
    safety: 'यह सिर्फ़ खेल है। असली तार कभी न छुएँ।',
    power: 'पावर',
    press: 'स्विच दबाओ!',
    next: 'आगे',
    retry: 'फिर से',
    all: 'पूरे गाँव में बिजली आ गई!',
    again: 'नई रात',
    back: 'पीछे',
    say: 'फिर से बोलो',
    mute: 'आवाज़',
    red: 'लाल तार',
    black: 'काला तार',
    green: 'हरा तार',
    thin: 'पतला लाल तार',
    hole: 'टर्मिनल',
    switch: 'स्विच',
    map: 'लेवल',
    level: 'लेवल',
    night: 'रात',
    wiring: 'तार जोड़ो',
    finding: 'गलती ढूँढो',
    settings: 'सेटिंग',
    voices: 'बोलना',
    language: 'भाषा',
    restart: 'शुरू से खेलो',
    sure: 'सारे लेवल और तारे चले जाएँगे। पक्का?',
    yes: 'हाँ',
    no: 'नहीं',
    locked: 'अभी बंद है',
    stars: 'तारे',
    credits: 'अक्षर: Baloo 2, Ek Type (OFL). तस्वीरें: Blender, Poly Haven (CC0).',
    sorry: 'इस फ़ोन पर खेल नहीं चल रहा। ब्राउज़र अपडेट करें।',
    fix: {
      dark: 'यह चल नहीं रहा। गलती ढूँढो।',
      boom: 'यहाँ धमाका हुआ था। गलती ढूँढो।',
      trip: 'मेन बार-बार गिरता है। गलती ढूँढो।',
      zap: 'छूने पर झटका लगता है। गलती ढूँढो।',
      burn: 'एक तार गरम होता है। गलती ढूँढो।',
      swap: 'चलता है, पर झटका देता है। गलती ढूँढो।',
      stuck: 'यह बंद ही नहीं होता। गलती ढूँढो।',
    },
    learnt: {
      bulb: 'लाल तार करंट लाता है।',
      fan: 'लाल से आता है, काले से लौटता है।',
      tv: 'अक्षर देखो: L लाल, N काला।',
      street: 'स्विच हमेशा लाल तार पर।',
      wash: 'हरा तार झटके से बचाता है।',
      lights: 'हर तारे का अपना लाल, अपना काला। दोनों को पूरा पावर।',
      sound: 'बड़ी मशीन, मोटा तार।',
      pump: 'स्विच लाल पर। लोहे की बॉडी पर हरा।',
      cooler: 'एसी बहुत करंट लेता है। मोटा तार चाहिए।',
      wheel: 'स्विच, मोटा तार, हरा तार। सब आ गया!',
    },
    places: {
      bulb: 'बड़ा बल्ब',
      fan: 'पंखा',
      tv: 'क्रिकेट टीवी',
      street: 'गली की बत्ती',
      wash: 'वॉशिंग मशीन',
      lights: 'त्योहार के सितारे',
      sound: 'साउंड सिस्टम',
      pump: 'पानी का पंप',
      cooler: 'एसी',
      wheel: 'बड़ा झूला',
    },
    jobs: {
      bulb: 'लाल तार को लाल तक खींचो।',
      fan: 'लाल में लाल। काले में काला।',
      tv: 'ध्यान से! लाल और काले की जगह बदल गई।',
      street: 'करंट पहले स्विच से होकर जाए।',
      wash: 'हरा भी लगाओ। वह बचाता है।',
      lights: 'दोनों सितारों को जोड़ो।',
      sound: 'बड़ी आवाज़ को मोटा तार चाहिए।',
      pump: 'पहले स्विच। और हरा मत भूलो।',
      cooler: 'मोटा तार। और हरा भी।',
      wheel: 'सबसे बड़ा! जो सीखा है सब लगाओ।',
    },
    bad: {
      dark: ['कुछ नहीं!', 'करंट वहाँ नहीं पहुँचा।'],
      boom: ['धड़ाम!', 'लाल और काला आपस में जुड़ गए।'],
      trip: ['ट्रिप!', 'हरे तार में करंट चला गया।'],
      zap: ['झटका!', 'लोहे की बॉडी में करंट है। हरे में हरा।'],
      burn: ['बहुत गरम!', 'पतला तार जल गया। मोटा लगाओ।'],
      swap: ['उल्टा!', 'चलेगा, पर झटका दे सकता है। लाल में लाल।'],
      stuck: ['बंद नहीं होता!', 'स्विच बेकार है। पहले उससे होकर जाओ।'],
    },
  },
};
