# WinCrypt/88 — Educational Cryptography, CTF Cryptanalysis & Typography Forensics Suite

An offline, zero-login, retro **1980s Windows 1.0 / 2.0 EGA 16-color** workstation for cryptography education, CTF cryptanalysis, and typography forensics. All computation executes locally in the browser (using WebCrypto, pure TypeScript RFC implementations, and a background Web Worker), and saved forensic cases persist locally in **IndexedDB** (`WinCrypt88DB`).

## Features

### Module A: Educational Cryptanalysis & Cipher Lab
- **Classical Cipher Solver & Frequency Analyzer**:
  - Real-time Shannon entropy (bits/byte), Index of Coincidence (IoC), Chi-squared ($\chi^2$) against English, EGA letter frequency histogram, and top bigrams/trigrams.
  - **Caesar** encrypt/decrypt and 26-shift Chi-squared brute-force solver.
  - **Vigenère** encrypt/decrypt and IoC key-length + column-wise Chi-squared cracker.
  - **Single-Byte & Repeating-Key XOR** hex/UTF-8 workbench with 256-key background brute-force solver.
  - **Monoalphabetic Substitution** cipher workbench.
- **Modern Cryptography Sandbox**:
  - **AES-256-GCM** (WebCrypto) with key/IV/AAD & separate 128-bit GMAC authentication tag verification.
  - **ChaCha20-Poly1305** (pure TypeScript RFC 8439) including live 4x4 internal state matrix inspection.
  - **RSA-OAEP (2048-bit SHA-256)** keypair generation, PEM inspection, encrypt/decrypt.
  - **Ed25519 / ECDSA P-256** digital signature generation and verification.
- **Hash Identifier & Encoding Pipeline**:
  - Auto-identify MD5, SHA-1, SHA-256, SHA-384, SHA-512, BLAKE3, Argon2, bcrypt, scrypt, and CRC32, plus live multi-hash digest calculation.
  - Composable chainable **Encoding Pipeline** (Base64, Base32, Hex, Binary, URL, ROT13, XOR Hex, Reverse).

### Module B: Typography & Text Forensics Suite
- **Unicode & Byte-Level Inspector**: Code points (`U+XXXX`), UTF-8 hex, UTF-16LE hex, script/block classification, and Bidirectional Override (`U+202E` Trojan Source) detection.
- **Homoglyph & Spoofing Detector**: Mixed-script confusable scanner (Cyrillic/Greek/Fullwidth lookalikes), red/yellow glyph highlighting, normalized ASCII skeleton, and RFC 3492 Punycode (`xn--`) preview.
- **Zero-Width & Whitespace Steganography**: Visualizer, binary extractor (`U+200B`/`U+200C`/trailing spaces/tabs), and sandbox stego encoder.
- **Font Table & Glyph Visualizer**: Pure TypeScript SFNT binary parser (`head`, `name`, `hhea`, `maxp`, `hmtx`, `cmap`, `loca`, `glyf`, `kern`) with a built-in synthetic `RetroMono.ttf` and `.ttf`/`.otf` file upload, vector contour plot, and 20x20 pixel grid rasterizer.

## Local Build & Run (Windows 10/11, macOS, Linux)

Prerequisites: **Node.js 20+** and **npm**.

```bash
# 1. Install dependencies
npm install

# 2. Run unit tests (pure cryptography & forensics engines)
npx tsx --test src/core/suite.test.ts

# 3. Start local development server on port 3000
npm run dev

# 4. Production build
npm run build
```
