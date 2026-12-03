use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use pbkdf2::pbkdf2_hmac;
use rand::RngCore;
use sha2::{Digest, Sha256};

const PBKDF2_ITERS: u32 = 100_000;
const ENC_PREFIX: &str = "NOTERA_ENC_V1:";

pub fn generate_salt() -> String {
    let mut salt = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut salt);
    B64.encode(salt)
}

pub fn derive_key(password: &str, salt_b64: &str) -> Result<[u8; 32], String> {
    let salt = B64
        .decode(salt_b64)
        .map_err(|e| format!("Invalid salt encoding: {e}"))?;
    let mut key = [0u8; 32];
    pbkdf2_hmac::<Sha256>(password.as_bytes(), &salt, PBKDF2_ITERS, &mut key);
    Ok(key)
}

pub fn make_verifier(key: &[u8; 32]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(b"notera-section-verifier-v1:");
    hasher.update(key);
    B64.encode(hasher.finalize())
}

pub fn encrypt_string(plaintext: &str, key: &[u8; 32]) -> Result<String, String> {
    if plaintext.is_empty() || plaintext.starts_with(ENC_PREFIX) {
        return Ok(plaintext.to_string());
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| format!("Cipher init failed: {e}"))?;
    let mut nonce_bytes = [0u8; 12];
    rand::thread_rng().fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_bytes())
        .map_err(|e| format!("Encryption failed: {e}"))?;
    let mut combined = Vec::with_capacity(12 + ciphertext.len());
    combined.extend_from_slice(&nonce_bytes);
    combined.extend_from_slice(&ciphertext);
    Ok(format!("{ENC_PREFIX}{}", B64.encode(combined)))
}

pub fn decrypt_string(encoded: &str, key: &[u8; 32]) -> Result<String, String> {
    let Some(payload) = encoded.strip_prefix(ENC_PREFIX) else {
        return Ok(encoded.to_string());
    };
    let raw = B64
        .decode(payload)
        .map_err(|e| format!("Ciphertext decode failed: {e}"))?;
    if raw.len() < 13 {
        return Err("Corrupted encrypted payload".to_string());
    }
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| format!("Cipher init failed: {e}"))?;
    let nonce = Nonce::from_slice(&raw[..12]);
    let plain_bytes = cipher
        .decrypt(nonce, &raw[12..])
        .map_err(|_| "Incorrect password or corrupted section data".to_string())?;
    String::from_utf8(plain_bytes).map_err(|e| format!("UTF-8 decode failed: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aes256_gcm_roundtrip_and_wrong_password_rejected() {
        let salt = generate_salt();
        let key = derive_key("secret-pass-123", &salt).unwrap();
        let bad_key = derive_key("wrong-pass", &salt).unwrap();
        assert_ne!(make_verifier(&key), make_verifier(&bad_key));

        let cipher = encrypt_string("جزوه محرمانه امتحان", &key).unwrap();
        assert!(cipher.starts_with(ENC_PREFIX));
        assert_eq!(
            decrypt_string(&cipher, &key).unwrap(),
            "جزوه محرمانه امتحان"
        );
        assert!(decrypt_string(&cipher, &bad_key).is_err());
    }
}
