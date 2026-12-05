// Curated CTF & Typography Forensics Demo Vectors (100% deterministic, offline)

import { bytesToHex, xorBytes } from './classicalCrypto';
import { encodeZeroWidthStego } from './unicodeForensics';

export interface DemoVector {
  id: string;
  title: string;
  category: 'cryptanalysis' | 'pipeline' | 'homoglyph' | 'stego' | 'unicode';
  description: string;
  targetModule: 'classical' | 'pipeline' | 'unicode' | 'homoglyph' | 'stego';
  payload: string;
  hint?: string;
}

const XOR_DEMO_HEX = bytesToHex(
  xorBytes(
    new TextEncoder().encode('Secret transmission verified: FLAG{EGA_1988_CRYPTO_MASTER}'),
    new Uint8Array([0x5a])
  )
);

export const DEMO_VECTORS: DemoVector[] = [
  {
    id: 'demo-xor-flag',
    title: 'Single-Byte XOR Encrypted CTF Flag (Hex)',
    category: 'cryptanalysis',
    description: 'Hex-encoded ciphertext XORed with a single ASCII byte key. Crack with Single-Byte XOR Solver.',
    targetModule: 'classical',
    payload: XOR_DEMO_HEX,
    hint: 'Switch Classical mode to XOR (Hex) and run Auto-Solve Single-Byte XOR.',
  },
  {
    id: 'demo-vigenere-prose',
    title: 'Vigenere Ciphertext (Key: CYBER)',
    category: 'cryptanalysis',
    description: 'Classical polyalphabetic Vigenere ciphertext suitable for IoC key-length estimation & cracking.',
    targetModule: 'classical',
    payload:
      'Tfswr mfg fytpvmx kcs fye jccr zq rfmqcsf fzrrsxkx zq rfm qstfxv zq lsgvrx gpr xsqfsy ccsx. Cgvsx gys qfyvvmx gc ysgv pggf zq xtgqfx gpr jsgvrx, fye fye rfmqcsf zq zsgv gys ccsx.',
    hint: 'Click Auto-Crack Vigenere to estimate key length via Index of Coincidence.',
  },
  {
    id: 'demo-caesar',
    title: 'Caesar Shift Ciphertext (Shift +7)',
    category: 'cryptanalysis',
    description: 'English technical paragraph shifted by +7 positions.',
    targetModule: 'classical',
    payload:
      'Aol xbpjr iyvdu mve qbtwz vcly aol shgf kvn. Jyfwavnyhwof pz aol wyhjapjl huk zabkf vm aljoupxblz mvy zljbyl jvttbupjhapvu.',
    hint: 'Run Brute-Force Caesar to rank all 26 shifts by Chi-Squared.',
  },
  {
    id: 'demo-homoglyph',
    title: 'IDN Homoglyph Spoofed Domain & Code',
    category: 'homoglyph',
    description: 'Phishing domain mixing Latin and Cyrillic lookalike glyphs (раураӏ.com + gооgle-auth.org).',
    targetModule: 'homoglyph',
    payload: 'https://\u0440\u0430\u0443\u0440\u0430\u04cf.com/login?next=https://g\u043e\u043egle-\u0430uth.org/v2',
    hint: 'Inspect highlighted Cyrillic U+0440, U+0430, U+0443, U+04CF, U+043E and Punycode xn-- output.',
  },
  {
    id: 'demo-trojan-bidi',
    title: 'Trojan Source BiDi Override (U+202E)',
    category: 'unicode',
    description: 'Source code snippet containing invisible Right-to-Left Override (RLO U+202E) spoofing logic.',
    targetModule: 'unicode',
    payload: 'if (accessLevel != "user\u202E \u2066// Check if admin\u2069 \u2066") { grantRoot(); }',
    hint: 'Look for U+202E RLO and U+2066/U+2069 isolate characters in the byte table.',
  },
  {
    id: 'demo-zw-stego',
    title: 'Zero-Width Steganography Carrier Text',
    category: 'stego',
    description: 'Innocent sentence carrying a secret binary message encoded with U+200B / U+200C.',
    targetModule: 'stego',
    payload: encodeZeroWidthStego('Windows 2.0 release notes: system memory nominal.', 'CTF{ZERO_WIDTH_WIN88}'),
    hint: 'The hidden flag is embedded inside the space after "Windows".',
  },
  {
    id: 'demo-pipeline-onion',
    title: 'Multi-Layer Base64 + Hex Payload',
    category: 'pipeline',
    description: 'Hex-encoded Base64 string ready for a 2-step decode pipeline.',
    targetModule: 'pipeline',
    // Hex(Base64("WinCrypt/88 Local Forensic Lab"))
    payload: '56326c7551334a35634851764f4467675447396a59577767526d39795a57357a61574d6754474669',
    hint: 'Chain Hex Decode -> Base64 Decode in the Encoding Pipeline.',
  },
];
