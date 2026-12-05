import React, { useState } from 'react';
import {
  aes256GcmDecrypt,
  aes256GcmEncrypt,
  chacha20Poly1305Decrypt,
  chacha20Poly1305Encrypt,
  type ChaChaStateSnapshot,
  generateRandomHex,
  generateRsaOaepKeys,
  generateSigningKeys,
  rsaDecrypt,
  rsaEncrypt,
  type RsaKeyBundle,
  type SigningKeyBundle,
  signMessage,
  verifySignature,
} from '../core/modernCrypto';

interface ModernCryptoLabProps {
  onTelemetry: (opName: string, elapsedUs: number, encoding?: string, byteLength?: number) => void;
  onError: (title: string, msg: string) => void;
}

type ModernTab = 'aes' | 'chacha' | 'rsa' | 'sign';

export const ModernCryptoLab: React.FC<ModernCryptoLabProps> = ({ onTelemetry, onError }) => {
  const [tab, setTab] = useState<ModernTab>('aes');
  const [plaintext, setPlaintext] = useState('Authenticated encryption prevents ciphertext malleability.');
  const [aad, setAad] = useState('WINCRYPT88-HEADER');

  // AES-256-GCM state
  const [aesKeyHex, setAesKeyHex] = useState(() => generateRandomHex(32));
  const [aesIvHex, setAesIvHex] = useState(() => generateRandomHex(12));
  const [aesCtHex, setAesCtHex] = useState('');
  const [aesTagHex, setAesTagHex] = useState('');
  const [aesDecrypted, setAesDecrypted] = useState('');

  // ChaCha20-Poly1305 state
  const [chachaKeyHex, setChachaKeyHex] = useState(
    '808182838485868788898a8b8c8d8e8f909192939495969798999a9b9c9d9e9f'
  );
  const [chachaNonceHex, setChachaNonceHex] = useState('070000004041424344454647');
  const [chachaCtHex, setChachaCtHex] = useState('');
  const [chachaTagHex, setChachaTagHex] = useState('');
  const [chachaDecrypted, setChachaDecrypted] = useState('');
  const [chachaState, setChachaState] = useState<ChaChaStateSnapshot | null>(null);

  // RSA state
  const [rsaBundle, setRsaBundle] = useState<RsaKeyBundle | null>(null);
  const [rsaCtHex, setRsaCtHex] = useState('');
  const [rsaDecrypted, setRsaDecrypted] = useState('');

  // Signing state
  const [sigBundle, setSigBundle] = useState<SigningKeyBundle | null>(null);
  const [sigHex, setSigHex] = useState('');
  const [sigVerifyStatus, setSigVerifyStatus] = useState<string>('');

  const ptBytes = () => new TextEncoder().encode(plaintext).length;

  const handleAesEncrypt = async () => {
    const t0 = performance.now();
    const res = await aes256GcmEncrypt(aesKeyHex, aesIvHex, plaintext, aad);
    const us = Math.round((performance.now() - t0) * 1000);
    if (!res.ok) {
      onError('AES-256-GCM Input Error', res.error);
      return;
    }
    setAesCtHex(res.ciphertextHex);
    setAesTagHex(res.tagHex);
    setAesDecrypted('');
    onTelemetry('AES-256-GCM ENCRYPT', us, 'HEX / UTF-8', ptBytes());
  };

  const handleAesDecrypt = async () => {
    const t0 = performance.now();
    const res = await aes256GcmDecrypt(aesKeyHex, aesIvHex, aesCtHex, aesTagHex, aad);
    const us = Math.round((performance.now() - t0) * 1000);
    if (!res.ok) {
      onError('AES-256-GCM Verification Error', res.error);
      return;
    }
    setAesDecrypted(res.plaintext);
    onTelemetry('AES-256-GCM DECRYPT', us, 'UTF-8', ptBytes());
  };

  const handleChaChaEncrypt = () => {
    const t0 = performance.now();
    const res = chacha20Poly1305Encrypt(chachaKeyHex, chachaNonceHex, plaintext, aad);
    const us = Math.round((performance.now() - t0) * 1000);
    if (!res.ok) {
      onError('ChaCha20-Poly1305 Error', res.error);
      return;
    }
    setChachaCtHex(res.ciphertextHex);
    setChachaTagHex(res.tagHex);
    setChachaState(res.state);
    setChachaDecrypted('');
    onTelemetry('CHACHA20-POLY1305 ENCRYPT', us, 'HEX / UTF-8', ptBytes());
  };

  const handleChaChaDecrypt = () => {
    const t0 = performance.now();
    const res = chacha20Poly1305Decrypt(chachaKeyHex, chachaNonceHex, chachaCtHex, chachaTagHex, aad);
    const us = Math.round((performance.now() - t0) * 1000);
    if (!res.ok) {
      onError('Poly1305 Tag Failure', res.error);
      return;
    }
    setChachaDecrypted(res.plaintext);
    onTelemetry('CHACHA20-POLY1305 DECRYPT', us, 'UTF-8', ptBytes());
  };

  const handleGenRsa = async () => {
    const t0 = performance.now();
    const bundle = await generateRsaOaepKeys();
    setRsaBundle(bundle);
    setRsaCtHex('');
    setRsaDecrypted('');
    onTelemetry('RSA-2048 KEYGEN', Math.round((performance.now() - t0) * 1000), 'PEM', ptBytes());
  };

  const handleRsaEncrypt = async () => {
    if (!rsaBundle) {
      onError('Missing RSA Keypair', 'Generate an RSA-2048 keypair first.');
      return;
    }
    const t0 = performance.now();
    const res = await rsaEncrypt(rsaBundle.publicKey, plaintext);
    if (!res.ok) {
      onError('RSA-OAEP Error', res.error);
      return;
    }
    setRsaCtHex(res.ciphertextHex);
    onTelemetry('RSA-OAEP ENCRYPT', Math.round((performance.now() - t0) * 1000), 'HEX', ptBytes());
  };

  const handleRsaDecrypt = async () => {
    if (!rsaBundle) {
      onError('Missing RSA Keypair', 'Generate an RSA-2048 keypair first.');
      return;
    }
    const t0 = performance.now();
    const res = await rsaDecrypt(rsaBundle.privateKey, rsaCtHex);
    if (!res.ok) {
      onError('RSA-OAEP Decryption Error', res.error);
      return;
    }
    setRsaDecrypted(res.plaintext);
    onTelemetry('RSA-OAEP DECRYPT', Math.round((performance.now() - t0) * 1000), 'UTF-8', ptBytes());
  };

  const handleGenSign = async () => {
    const t0 = performance.now();
    const b = await generateSigningKeys();
    setSigBundle(b);
    setSigHex('');
    setSigVerifyStatus('');
    onTelemetry(`${b.algorithm} KEYGEN`, Math.round((performance.now() - t0) * 1000), 'HEX', ptBytes());
  };

  const handleSign = async () => {
    if (!sigBundle) {
      onError('Missing Signing Key', 'Generate an Ed25519 / ECDSA keypair first.');
      return;
    }
    const t0 = performance.now();
    const s = await signMessage(sigBundle, plaintext);
    setSigHex(s);
    setSigVerifyStatus('');
    onTelemetry(`${sigBundle.algorithm} SIGN`, Math.round((performance.now() - t0) * 1000), 'HEX', ptBytes());
  };

  const handleVerify = async () => {
    if (!sigBundle) {
      onError('Missing Signing Key', 'Generate a keypair first.');
      return;
    }
    const t0 = performance.now();
    const res = await verifySignature(sigBundle, plaintext, sigHex);
    if (!res.ok) {
      onError('Signature Verification Error', res.error);
      return;
    }
    setSigVerifyStatus(res.valid ? 'VALID SIGNATURE (AUTHENTIC)' : 'INVALID SIGNATURE (TAMPERED OR WRONG KEY)');
    onTelemetry(`${sigBundle.algorithm} VERIFY`, Math.round((performance.now() - t0) * 1000), 'HEX', ptBytes());
  };

  return (
    <div className="space-y-3 p-3 text-xs">
      {/* Algorithm selector */}
      <div className="flex flex-wrap gap-1 border-b-2 border-black pb-2">
        {(
          [
            ['aes', 'AES-256-GCM (AEAD)'],
            ['chacha', 'ChaCha20-Poly1305 (RFC 8439)'],
            ['rsa', 'RSA-OAEP (2048-bit)'],
            ['sign', 'Ed25519 / ECDSA Signatures'],
          ] as Array<[ModernTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`win-btn ${tab === id ? 'win-btn-active' : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Shared Plaintext / Message */}
      <div className="grid gap-2 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label htmlFor="modern-plaintext" className="mb-1 block font-bold">
            PLAINTEXT / MESSAGE PAYLOAD
          </label>
          <input
            id="modern-plaintext"
            type="text"
            value={plaintext}
            onChange={(e) => setPlaintext(e.target.value)}
            className="win-input w-full"
          />
        </div>
        {(tab === 'aes' || tab === 'chacha') && (
          <div>
            <label htmlFor="modern-aad" className="mb-1 block font-bold">
              ASSOCIATED DATA (AAD)
            </label>
            <input
              id="modern-aad"
              type="text"
              value={aad}
              onChange={(e) => setAad(e.target.value)}
              className="win-input w-full"
            />
          </div>
        )}
      </div>

      {tab === 'aes' && (
        <div className="space-y-2 border-2 border-black bg-[#AAAAAA]/30 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="aes-key" className="font-bold">
                  256-Bit Key (64 Hex Chars)
                </label>
                <button type="button" onClick={() => setAesKeyHex(generateRandomHex(32))} className="win-btn">
                  Random Key
                </button>
              </div>
              <input
                id="aes-key"
                type="text"
                value={aesKeyHex}
                onChange={(e) => setAesKeyHex(e.target.value)}
                className="win-input w-full font-mono"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="aes-iv" className="font-bold">
                  96-Bit IV / Nonce (24 Hex Chars)
                </label>
                <button type="button" onClick={() => setAesIvHex(generateRandomHex(12))} className="win-btn">
                  Random IV
                </button>
              </div>
              <input
                id="aes-iv"
                type="text"
                value={aesIvHex}
                onChange={(e) => setAesIvHex(e.target.value)}
                className="win-input w-full font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={handleAesEncrypt} className="win-btn-primary">
              Encrypt AES-256-GCM
            </button>
            <button type="button" onClick={handleAesDecrypt} className="win-btn">
              Decrypt &amp; Verify GCM Tag
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="aes-ct" className="mb-1 block font-bold">
                Ciphertext (Hex)
              </label>
              <textarea
                id="aes-ct"
                rows={2}
                value={aesCtHex}
                onChange={(e) => setAesCtHex(e.target.value)}
                className="win-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="aes-tag" className="mb-1 block font-bold">
                128-Bit GMAC Authentication Tag (Hex)
              </label>
              <textarea
                id="aes-tag"
                rows={2}
                value={aesTagHex}
                onChange={(e) => setAesTagHex(e.target.value)}
                className="win-input w-full font-mono"
              />
            </div>
          </div>

          {aesDecrypted && (
            <div className="border-2 border-black bg-[#FFFF55] p-2 font-bold">
              VERIFIED PLAINTEXT: {aesDecrypted}
            </div>
          )}
        </div>
      )}

      {tab === 'chacha' && (
        <div className="space-y-2 border-2 border-black bg-[#AAAAAA]/30 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="chacha-key" className="font-bold">
                  256-Bit Key (64 Hex)
                </label>
                <button type="button" onClick={() => setChachaKeyHex(generateRandomHex(32))} className="win-btn">
                  Random Key
                </button>
              </div>
              <input
                id="chacha-key"
                type="text"
                value={chachaKeyHex}
                onChange={(e) => setChachaKeyHex(e.target.value)}
                className="win-input w-full font-mono"
              />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label htmlFor="chacha-nonce" className="font-bold">
                  96-Bit Nonce (24 Hex)
                </label>
                <button type="button" onClick={() => setChachaNonceHex(generateRandomHex(12))} className="win-btn">
                  Random Nonce
                </button>
              </div>
              <input
                id="chacha-nonce"
                type="text"
                value={chachaNonceHex}
                onChange={(e) => setChachaNonceHex(e.target.value)}
                className="win-input w-full font-mono"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleChaChaEncrypt} className="win-btn-primary">
              Encrypt ChaCha20-Poly1305
            </button>
            <button type="button" onClick={handleChaChaDecrypt} className="win-btn">
              Decrypt &amp; Verify Poly1305 Tag
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="chacha-ct" className="mb-1 block font-bold">
                Ciphertext (Hex)
              </label>
              <textarea
                id="chacha-ct"
                rows={2}
                value={chachaCtHex}
                onChange={(e) => setChachaCtHex(e.target.value)}
                className="win-input w-full font-mono"
              />
            </div>
            <div>
              <label htmlFor="chacha-tag" className="mb-1 block font-bold">
                Poly1305 16-Byte Tag (Hex)
              </label>
              <textarea
                id="chacha-tag"
                rows={2}
                value={chachaTagHex}
                onChange={(e) => setChachaTagHex(e.target.value)}
                className="win-input w-full font-mono"
              />
            </div>
          </div>

          {chachaDecrypted && (
            <div className="border-2 border-black bg-[#FFFF55] p-2 font-bold">
              VERIFIED PLAINTEXT: {chachaDecrypted}
            </div>
          )}

          {chachaState && (
            <div className="border-2 border-black bg-[#FFFFFF] p-2">
              <div className="mb-1 font-bold">
                EDUCATIONAL STATE MATRIX (4x4 32-BIT WORDS — BLOCK COUNTER = 1)
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <div className="mb-1 text-[11px] font-bold">Initial Matrix (&quot;expand 32-byte k&quot; | Key | Cnt | Nonce)</div>
                  <div className="grid grid-cols-4 gap-1 font-mono text-[11px]">
                    {chachaState.initialMatrix.map((w, i) => (
                      <div key={i} className="border border-black bg-[#AAAAAA]/25 px-1 py-0.5 text-center">
                        {w.toString(16).padStart(8, '0')}
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[11px] font-bold">After 20 ARX Quarter-Rounds + Initial Feed-Forward</div>
                  <div className="grid grid-cols-4 gap-1 font-mono text-[11px]">
                    {chachaState.after20Rounds.map((w, i) => (
                      <div key={i} className="border border-black bg-[#00AAAA]/25 px-1 py-0.5 text-center">
                        {w.toString(16).padStart(8, '0')}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'rsa' && (
        <div className="space-y-2 border-2 border-black bg-[#AAAAAA]/30 p-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleGenRsa} className="win-btn-primary">
              Generate RSA-2048 OAEP-SHA256 Keypair
            </button>
            <button type="button" onClick={handleRsaEncrypt} className="win-btn">
              Encrypt with Public Key
            </button>
            <button type="button" onClick={handleRsaDecrypt} className="win-btn">
              Decrypt with Private Key
            </button>
          </div>
          {rsaBundle && (
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <div className="mb-1 font-bold">Public Key (SPKI PEM)</div>
                <textarea readOnly rows={4} value={rsaBundle.publicKeyPem} className="win-input w-full text-[10px]" />
              </div>
              <div>
                <div className="mb-1 font-bold">RSA Ciphertext (Hex)</div>
                <textarea
                  rows={4}
                  value={rsaCtHex}
                  onChange={(e) => setRsaCtHex(e.target.value)}
                  className="win-input w-full font-mono text-[11px]"
                />
              </div>
            </div>
          )}
          {rsaDecrypted && (
            <div className="border-2 border-black bg-[#FFFF55] p-2 font-bold">
              RSA DECRYPTED: {rsaDecrypted}
            </div>
          )}
        </div>
      )}

      {tab === 'sign' && (
        <div className="space-y-2 border-2 border-black bg-[#AAAAAA]/30 p-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleGenSign} className="win-btn-primary">
              Generate Ed25519 / ECDSA Keypair
            </button>
            <button type="button" onClick={handleSign} className="win-btn">
              Sign Message
            </button>
            <button type="button" onClick={handleVerify} className="win-btn">
              Verify Signature
            </button>
          </div>
          {sigBundle && (
            <div className="space-y-2">
              <div className="border border-black bg-[#FFFFFF] p-2 font-mono text-[11px]">
                <span className="font-bold">Algorithm:</span> {sigBundle.algorithm} |{' '}
                <span className="font-bold">Public Key:</span> {sigBundle.publicKeyHex}
              </div>
              <div>
                <label htmlFor="sig-hex" className="mb-1 block font-bold">
                  Signature (Hex)
                </label>
                <textarea
                  id="sig-hex"
                  rows={2}
                  value={sigHex}
                  onChange={(e) => setSigHex(e.target.value)}
                  className="win-input w-full font-mono"
                />
              </div>
            </div>
          )}
          {sigVerifyStatus && (
            <div
              className={`border-2 border-black p-2 font-bold ${
                sigVerifyStatus.startsWith('VALID') ? 'bg-[#55FF55]' : 'bg-[#FF5555] text-black'
              }`}
            >
              {sigVerifyStatus}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
