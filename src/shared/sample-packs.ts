import type { BoardType, GeneratedMcq } from './study-utils.ts';

export interface SamplePackPage {
  pageNumber: number;
  topic: string;
  ocrText: string;
  ocrTextHi: string;
  summary: string;
  summaryHi: string;
  mcqs: GeneratedMcq[];
}

export interface SampleStudyPack {
  slug: string;
  title: string;
  studentClass: number;
  board: BoardType;
  subject: string;
  language: 'bilingual' | 'hi' | 'en';
  overview: string;
  overviewHi: string;
  keyTerms: string[];
  pages: SamplePackPage[];
}

export const SAMPLE_STUDY_PACKS: SampleStudyPack[] = [
  {
    slug: 'class10-science-chemical-reactions',
    title: 'Chemical Reactions & Equations (रासायनिक अभिक्रियाएँ एवं समीकरण)',
    studentClass: 10,
    board: 'MP Board',
    subject: 'Science',
    language: 'bilingual',
    overview:
      'High-weightage Class 10 chapter covering balanced chemical equations, combination, decomposition, displacement, double displacement, and redox reactions frequently asked in MP Board and CBSE exams.',
    overviewHi:
      'कक्षा 10 का यह महत्वपूर्ण अध्याय संतुलित रासायनिक समीकरण, संयोजन, वियोजन, विस्थापन, द्विविस्थापन तथा रेडॉक्स अभिक्रियाओं को सरल भाषा में समझाता है।',
    keyTerms: ['Balanced Equation', 'Exothermic', 'Endothermic', 'Oxidation', 'Reduction', 'Corrosion'],
    pages: [
      {
        pageNumber: 1,
        topic: 'Balanced Equations',
        ocrText:
          'A chemical reaction rearranges atoms to form new substances. According to the Law of Conservation of Mass, mass can neither be created nor destroyed in a chemical reaction. Therefore, the number of atoms of each element must remain equal on both sides: 2Mg + O2 -> 2MgO.',
        ocrTextHi:
          'रासायनिक अभिक्रिया में परमाणु पुनर्व्यवस्थित होकर नए पदार्थ बनाते हैं। द्रव्यमान संरक्षण के नियम के अनुसार किसी रासायनिक अभिक्रिया में द्रव्यमान का न तो निर्माण होता है और न ही विनाश। इसलिए दोनों ओर प्रत्येक तत्व के परमाणुओं की संख्या समान होनी चाहिए: 2Mg + O2 -> 2MgO।',
        summary:
          'Chemical equations must be balanced to satisfy the Law of Conservation of Mass, keeping atom counts identical for reactants and products.',
        summaryHi:
          'द्रव्यमान संरक्षण के नियम का पालन करने के लिए अभिकारकों और उत्पादों में प्रत्येक तत्व के परमाणुओं की संख्या बराबर रखनी होती है।',
        mcqs: [
          {
            topic: 'Balanced Equations',
            question: 'Which law requires every chemical equation to be balanced?',
            questionHi: 'प्रत्येक रासायनिक समीकरण को संतुलित करना किस नियम के कारण आवश्यक है?',
            options: [
              'Law of Conservation of Mass',
              'Ohm’s Law',
              'Law of Reflection',
              'Boyle’s Law',
            ],
            optionsHi: [
              'द्रव्यमान संरक्षण का नियम',
              'ओम का नियम',
              'परावर्तन का नियम',
              'बॉयल का नियम',
            ],
            correctIndex: 0,
            explanation: 'Total mass of products must equal total mass of reactants because atoms are conserved during a reaction.',
            explanationHi: 'अभिक्रिया में परमाणु नष्ट या निर्मित नहीं होते, इसलिए उत्पाद और अभिकारक का कुल द्रव्यमान समान रहता है।',
            marks: 1,
            difficulty: 'easy',
          },
          {
            topic: 'Balanced Equations',
            question: 'In the balanced equation 2Mg + O2 -> 2MgO, how many oxygen atoms are on each side?',
            questionHi: 'संतुलित समीकरण 2Mg + O2 -> 2MgO में दोनों ओर ऑक्सीजन के कितने परमाणु हैं?',
            options: ['1', '2', '3', '4'],
            optionsHi: ['1', '2', '3', '4'],
            correctIndex: 1,
            explanation: 'O2 provides 2 oxygen atoms on the left, and 2MgO also contains 2 oxygen atoms on the right.',
            explanationHi: 'बाईं ओर O2 में 2 ऑक्सीजन परमाणु हैं और दाईं ओर 2MgO में भी 2 ऑक्सीजन परमाणु हैं।',
            marks: 1,
            difficulty: 'easy',
          },
        ],
      },
      {
        pageNumber: 2,
        topic: 'Types of Reactions',
        ocrText:
          'Combination reaction joins two or more substances into one product, such as CaO + H2O -> Ca(OH)2 + Heat (exothermic). Decomposition breaks a single compound into simpler products using heat, light, or electricity, like 2FeSO4 -> Fe2O3 + SO2 + SO3.',
        ocrTextHi:
          'संयोजन अभिक्रिया में दो या अधिक पदार्थ मिलकर एक उत्पाद बनाते हैं, जैसे CaO + H2O -> Ca(OH)2 + ऊष्मा (ऊष्माक्षेपी)। वियोजन अभिक्रिया में एकल यौगिक ऊष्मा, प्रकाश या विद्युत से टूटकर सरल पदार्थ बनाता है।',
        summary:
          'Combination reactions unite reactants (often releasing heat), while decomposition reactions break down compounds via thermal, electrolytic, or photolytic energy.',
        summaryHi:
          'संयोजन अभिक्रिया में अभिकारक जुड़ते हैं (प्रायः ऊष्मा निकलती है), जबकि वियोजन अभिक्रिया में यौगिक ऊष्मा, प्रकाश या विद्युत द्वारा टूटते हैं।',
        mcqs: [
          {
            topic: 'Types of Reactions',
            question: 'The reaction CaO + H2O -> Ca(OH)2 + Heat is an example of which type?',
            questionHi: 'CaO + H2O -> Ca(OH)2 + ऊष्मा किस प्रकार की अभिक्रिया का उदाहरण है?',
            options: [
              'Exothermic combination reaction',
              'Endothermic displacement reaction',
              'Double displacement reaction',
              'Photolytic decomposition reaction',
            ],
            optionsHi: [
              'ऊष्माक्षेपी संयोजन अभिक्रिया',
              'ऊष्माशोषी विस्थापन अभिक्रिया',
              'द्विविस्थापन अभिक्रिया',
              'प्रकाशिक वियोजन अभिक्रिया',
            ],
            correctIndex: 0,
            explanation: 'Two reactants combine into a single product (slaked lime) while releasing heat energy.',
            explanationHi: 'इसमें दो अभिकारक मिलकर एकल उत्पाद (बुझा हुआ चूना) बनाते हैं और ऊष्मा उत्सर्जित होती है।',
            marks: 1,
            difficulty: 'medium',
          },
          {
            topic: 'Types of Reactions',
            question: 'Which energy source decomposes silver chloride (2AgCl -> 2Ag + Cl2) in black-and-white photography?',
            questionHi: 'श्याम-श्वेत फोटोग्राफी में सिल्वर क्लोराइड (2AgCl -> 2Ag + Cl2) को कौन-सी ऊर्जा वियोजित करती है?',
            options: ['Sunlight', 'Sound waves', 'Magnetic force', 'Friction'],
            optionsHi: ['सूर्य का प्रकाश', 'ध्वनि तरंगें', 'चुंबकीय बल', 'घर्षण'],
            correctIndex: 0,
            explanation: 'Silver chloride undergoes photolytic decomposition when exposed to sunlight.',
            explanationHi: 'सूर्य के प्रकाश की उपस्थिति में सिल्वर क्लोराइड का प्रकाशिक अपघटन होता है।',
            marks: 1,
            difficulty: 'medium',
          },
        ],
      },
      {
        pageNumber: 3,
        topic: 'Redox & Corrosion',
        ocrText:
          'Oxidation is the gain of oxygen or loss of hydrogen; reduction is the loss of oxygen or gain of hydrogen. In CuO + H2 -> Cu + H2O, CuO is reduced to Cu while H2 is oxidized to H2O. Corrosion rusts iron in moist air, and rancidity spoils oily food via oxidation.',
        ocrTextHi:
          'उपचयन (ऑक्सीकरण) में ऑक्सीजन की वृद्धि या हाइड्रोजन का ह्रास होता है, जबकि अपचयन में ऑक्सीजन का ह्रास या हाइड्रोजन की वृद्धि होती है। CuO + H2 -> Cu + H2O में CuO का अपचयन और H2 का उपचयन होता है। संक्षारण और विकृतगंधिता ऑक्सीकरण के सामान्य प्रभाव हैं।',
        summary:
          'Oxidation and reduction happen simultaneously in redox reactions. Rusting of metals (corrosion) and spoilage of fats/oils (rancidity) are everyday oxidation effects.',
        summaryHi:
          'रेडॉक्स अभिक्रिया में ऑक्सीकरण और अपचयन साथ-साथ होते हैं। धातुओं पर जंग लगना (संक्षारण) और तैलीय भोजन खराब होना (विकृतगंधिता) इसके दैनिक उदाहरण हैं।',
        mcqs: [
          {
            topic: 'Redox & Corrosion',
            question: 'In the reaction CuO + H2 -> Cu + H2O, which substance is oxidized?',
            questionHi: 'अभिक्रिया CuO + H2 -> Cu + H2O में किस पदार्थ का ऑक्सीकरण होता है?',
            options: ['CuO', 'H2', 'Cu', 'H2O'],
            optionsHi: ['CuO', 'H2', 'Cu', 'H2O'],
            correctIndex: 1,
            explanation: 'Hydrogen (H2) gains oxygen to form water (H2O), so H2 is oxidized.',
            explanationHi: 'हाइड्रोजन (H2) ऑक्सीजन प्राप्त कर जल (H2O) बनाता है, अतः H2 का ऑक्सीकरण हुआ।',
            marks: 1,
            difficulty: 'medium',
          },
          {
            topic: 'Redox & Corrosion',
            question: 'Which gas is flushed into crisp packets to prevent rancidity?',
            questionHi: 'चिप्स की थैलियों में विकृतगंधिता रोकने के लिए कौन-सी गैस भरी जाती है?',
            options: ['Oxygen', 'Nitrogen', 'Chlorine', 'Hydrogen'],
            optionsHi: ['ऑक्सीजन', 'नाइट्रोजन', 'क्लोरीन', 'हाइड्रोजन'],
            correctIndex: 1,
            explanation: 'Nitrogen is unreactive and displaces oxygen, stopping oxidation of fats and oils.',
            explanationHi: 'नाइट्रोजन अक्रिय गैस है जो ऑक्सीजन को हटाकर वसा के ऑक्सीकरण को रोकती है।',
            marks: 1,
            difficulty: 'easy',
          },
        ],
      },
    ],
  },
  {
    slug: 'class10-maths-quadratic-equations',
    title: 'Quadratic Equations (द्विघात समीकरण)',
    studentClass: 10,
    board: 'CBSE',
    subject: 'Mathematics',
    language: 'bilingual',
    overview:
      'Essential Class 10 board chapter covering standard form ax^2 + bx + c = 0, quadratic formula, and discriminant-based nature of roots.',
    overviewHi:
      'कक्षा 10 बोर्ड परीक्षा के लिए महत्वपूर्ण अध्याय: मानक रूप ax^2 + bx + c = 0, श्रीधराचार्य/द्विघात सूत्र और विविक्तकर द्वारा मूलों की प्रकृति।',
    keyTerms: ['Standard Form', 'Discriminant', 'Real Roots', 'Quadratic Formula', 'Factorization'],
    pages: [
      {
        pageNumber: 1,
        topic: 'Discriminant & Nature of Roots',
        ocrText:
          'A quadratic equation has the standard form ax^2 + bx + c = 0 where a != 0. The discriminant is D = b^2 - 4ac. If D > 0, roots are real and distinct. If D = 0, roots are real and equal (-b/2a). If D < 0, there are no real roots.',
        ocrTextHi:
          'द्विघात समीकरण का मानक रूप ax^2 + bx + c = 0 (जहाँ a != 0) है। विविक्तकर D = b^2 - 4ac होता है। यदि D > 0 हो तो दो भिन्न वास्तविक मूल, D = 0 हो तो दो समान वास्तविक मूल और D < 0 हो तो कोई वास्तविक मूल नहीं होते।',
        summary:
          'Check D = b^2 - 4ac before solving: positive yields two distinct real roots, zero gives repeated equal roots, and negative yields no real roots.',
        summaryHi:
          'हल करने से पहले विविक्तकर D = b^2 - 4ac की जाँच करें: धनात्मक पर दो भिन्न मूल, शून्य पर दो समान मूल और ऋणात्मक पर कोई वास्तविक मूल नहीं।',
        mcqs: [
          {
            topic: 'Discriminant & Nature of Roots',
            question: 'What is the discriminant of 2x^2 - 4x + 3 = 0?',
            questionHi: 'समीकरण 2x^2 - 4x + 3 = 0 का विविक्तकर (D) क्या होगा?',
            options: ['-8', '8', '0', '16'],
            optionsHi: ['-8', '8', '0', '16'],
            correctIndex: 0,
            explanation: 'D = b^2 - 4ac = (-4)^2 - 4(2)(3) = 16 - 24 = -8 (no real roots).',
            explanationHi: 'D = (-4)^2 - 4(2)(3) = 16 - 24 = -8 (अतः कोई वास्तविक मूल नहीं)।',
            marks: 2,
            difficulty: 'medium',
          },
          {
            topic: 'Discriminant & Nature of Roots',
            question: 'When a quadratic equation has two equal real roots, what is true about D?',
            questionHi: 'जब किसी द्विघात समीकरण के दो समान वास्तविक मूल हों, तो D का मान क्या होता है?',
            options: ['D > 0', 'D = 0', 'D < 0', 'D = 1'],
            optionsHi: ['D > 0', 'D = 0', 'D < 0', 'D = 1'],
            correctIndex: 1,
            explanation: 'Equal real roots occur precisely when the discriminant D = b^2 - 4ac equals zero.',
            explanationHi: 'समान वास्तविक मूल ठीक तभी मिलते हैं जब विविक्तकर D = b^2 - 4ac शून्य हो।',
            marks: 1,
            difficulty: 'easy',
          },
        ],
      },
      {
        pageNumber: 2,
        topic: 'Quadratic Formula',
        ocrText:
          'The roots of ax^2 + bx + c = 0 (with D >= 0) are given by x = (-b ± √(b^2 - 4ac)) / 2a. Always identify coefficients a, b, and c with their signs before substituting.',
        ocrTextHi:
          'ax^2 + bx + c = 0 (जब D >= 0) के मूल द्विघात सूत्र x = (-b ± √(b^2 - 4ac)) / 2a से निकाले जाते हैं। मान रखने से पहले चिह्नों सहित a, b और c को पहचानना आवश्यक है।',
        summary:
          'The quadratic formula reliably solves any solvable quadratic equation once coefficients a, b, and c are read with their correct signs.',
        summaryHi:
          'द्विघात सूत्र से किसी भी हल-योग्य समीकरण के मूल सीधे निकाले जा सकते हैं, बशर्ते a, b, c के चिह्न सही लिए जाएँ।',
        mcqs: [
          {
            topic: 'Quadratic Formula',
            question: 'What are the roots of x^2 - 5x + 6 = 0?',
            questionHi: 'समीकरण x^2 - 5x + 6 = 0 के मूल क्या हैं?',
            options: ['2 and 3', '-2 and -3', '1 and 6', '5 and 1'],
            optionsHi: ['2 और 3', '-2 और -3', '1 और 6', '5 और 1'],
            correctIndex: 0,
            explanation: 'Factoring gives (x - 2)(x - 3) = 0, so x = 2 or x = 3.',
            explanationHi: 'गुणनखंड करने पर (x - 2)(x - 3) = 0 मिलता है, इसलिए x = 2 और x = 3।',
            marks: 2,
            difficulty: 'easy',
          },
        ],
      },
    ],
  },
  {
    slug: 'class10-hindi-surdas-ke-pad',
    title: 'क्षितिज भाग 2 — सूरदास के पद',
    studentClass: 10,
    board: 'MP Board',
    subject: 'Hindi',
    language: 'hi',
    overview:
      'Class 10 Hindi (Kshitij Part 2) poetry summary covering Bhramargeet context, Gopiyon ka Uddhav se samvad, key idioms, and exam MCQs.',
    overviewHi:
      'कक्षा 10 हिंदी (क्षितिज भाग 2) के अंतर्गत सूरदास जी के भ्रमरगीत प्रसंग, गोपियों का उद्धव से संवाद, प्रमुख शब्दार्थ एवं बोर्ड परीक्षा उपयोगी MCQ।',
    keyTerms: ['भ्रमरगीत', 'सगुण भक्ति', 'निर्गुण योग', 'बड़भागी', 'ब्रजभाषा'],
    pages: [
      {
        pageNumber: 1,
        topic: 'भ्रमरगीत प्रसंग',
        ocrText:
          'उद्धव, तुम हौ अति बड़भागी। अपरस रहत सनेह तगा तैं, नाहिन मन अनुरागी। पुरइनि पात रहत जल भीतर, ता रस देह न दागी। इन पंक्तियों में गोपियाँ उद्धव पर व्यंग्य करते हुए कहती हैं कि श्रीकृष्ण के समीप रहकर भी वे प्रेम से अछूते हैं।',
        ocrTextHi:
          'उद्धव, तुम हौ अति बड़भागी। अपरस रहत सनेह तगा तैं, नाहिन मन अनुरागी। पुरइनि पात रहत जल भीतर, ता रस देह न दागी। गोपियाँ उद्धव पर व्यंग्य करती हैं कि वे कमल के पत्ते की तरह कृष्ण-प्रेम के जल में रहकर भी उससे अछूते हैं।',
        summary:
          'Gopiyas playfully mock Uddhav by calling him "lucky" because he lives near Krishna yet remains untouched by love, just like a lotus leaf in water.',
        summaryHi:
          'गोपियाँ उद्धव पर व्यंग्यपूर्वक उन्हें "बड़भागी" कहती हैं क्योंकि वे श्रीकृष्ण के पास रहकर भी प्रेम के बंधन से वैसे ही अछूते हैं जैसे जल में रहने वाला कमल का पत्ता।',
        mcqs: [
          {
            topic: 'भ्रमरगीत प्रसंग',
            question: '‘पुरइनि पात’ का क्या अर्थ है?',
            questionHi: '‘पुरइनि पात’ का क्या अर्थ है?',
            options: ['कमल का पत्ता', 'पीपल का पत्ता', 'केले का पत्ता', 'तुलसी का पत्ता'],
            optionsHi: ['कमल का पत्ता', 'पीपल का पत्ता', 'केले का पत्ता', 'तुलसी का पत्ता'],
            correctIndex: 0,
            explanation: 'ब्रजभाषा में पुरइनि पात का अर्थ कमल का पत्ता होता है, जिस पर पानी की बूँद नहीं ठहरती।',
            explanationHi: 'ब्रजभाषा में पुरइनि पात का अर्थ कमल का पत्ता होता है, जिस पर पानी की बूँद नहीं ठहरती।',
            marks: 1,
            difficulty: 'easy',
          },
          {
            topic: 'भ्रमरगीत प्रसंग',
            question: 'सूरदास के पद किस भाषा में रचित हैं?',
            questionHi: 'सूरदास के पद किस भाषा में रचित हैं?',
            options: ['अवधी', 'ब्रजभाषा', 'खड़ी बोली', 'बुंदेली'],
            optionsHi: ['अवधी', 'ब्रजभाषा', 'खड़ी बोली', 'बुंदेली'],
            correctIndex: 1,
            explanation: 'सूरदास जी ने कृष्ण-भक्ति के अधिकांश पद मधुर ब्रजभाषा में लिखे हैं।',
            explanationHi: 'सूरदास जी ने कृष्ण-भक्ति के अधिकांश पद मधुर ब्रजभाषा में लिखे हैं।',
            marks: 1,
            difficulty: 'easy',
          },
        ],
      },
    ],
  },
];
