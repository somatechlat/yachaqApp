import ExpoModulesCore
import Foundation
import Security

/**
 * Yachaq device keys — iOS side.
 *
 * Creates a non-extractable ECDSA P-256 keypair in the Secure Enclave
 * (`kSecAttrTokenIDSecureEnclave`). The private key can never be read out of
 * the enclave; `SecKeyCreateSignature` performs the signature inside it and,
 * when `requireUserAuth` was set, iOS prompts for Touch ID / passcode on every
 * signature (`.userPresence`).
 *
 * There is no software-key fallback: if the Secure Enclave cannot create the
 * key (simulator, no passcode, MDM restrictions) this module throws
 * `ERR_HARDWARE_KEY_UNAVAILABLE` and the app must surface the error.
 *
 * Wire format of `sign`: `base64url` of the ASN.1 DER `ECDSA-Sig-Value`
 * returned by `SecKeyCreateSignature(.ecdsaSignatureMessageX962SHA256)` —
 * i.e. ECDSA-P-256-SHA256 over the UTF-8 message, matching design doc §4.3.
 */
public class YachaqDeviceKeysModule: Module {
  public func definition() -> ModuleDefinition {
    Name("YachaqDeviceKeys")

    AsyncFunction("generateKeyPair") { (keyTag: String, requireUserAuth: Bool) throws -> [String: Any] in
      return try self.generateKeyPair(keyTag: keyTag, requireUserAuth: requireUserAuth)
    }

    AsyncFunction("sign") { (keyTag: String, message: String, promptTitle: String) throws -> String in
      return try self.sign(keyTag: keyTag, message: message, promptTitle: promptTitle)
    }

    AsyncFunction("hasKeyPair") { (keyTag: String) -> Bool in
      return self.loadPrivateKey(keyTag: keyTag) != nil
    }

    AsyncFunction("deleteKeyPair") { (keyTag: String) -> Bool in
      return self.deleteKeyPair(keyTag: keyTag)
    }

    AsyncFunction("getKeyInfo") { (keyTag: String) -> [String: Any]? in
      guard self.loadPrivateKey(keyTag: keyTag) != nil else {
        return nil
      }
      return [
        "backend": "secure-enclave",
        "hardwareBacked": true,
        "strongBox": false,
        "userAuthRequired": self.userAuthFlags(keyTag: keyTag),
      ]
    }
  }

  // MARK: - Tagging

  private func applicationTag(_ keyTag: String) -> Data {
    return ("ai.yachaq.devicekey." + keyTag).data(using: .utf8)!
  }

  private func keyQuery(_ keyTag: String) -> [String: Any] {
    return [
      kSecClass as String: kSecClassKey,
      kSecAttrApplicationTag as String: applicationTag(keyTag),
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeyClass as String: kSecAttrKeyClassPrivate,
      kSecReturnRef as String: true,
    ]
  }

  // MARK: - Key generation

  private func generateKeyPair(keyTag: String, requireUserAuth: Bool) throws -> [String: Any] {
    _ = deleteKeyPair(keyTag: keyTag)

    var accessControlError: Unmanaged<CFError>?
    var flags: SecAccessControlCreateFlags = [.privateKeyUsage]
    if requireUserAuth {
      flags.insert(.userPresence)
    }
    guard let accessControl = SecAccessControlCreateWithFlags(
      nil,
      kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly,
      flags,
      &accessControlError
    ) else {
      throw Exception(
        name: "AccessControlUnavailable",
        description: "Could not create SecAccessControl (is a passcode set on this device?)",
        code: "ERR_HARDWARE_KEY_UNAVAILABLE"
      )
    }

    var attributes: [String: Any] = [
      kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
      kSecAttrKeySizeInBits as String: 256,
      kSecAttrTokenID as String: kSecAttrTokenIDSecureEnclave,
      kSecPrivateKeyAttrs as String: [
        kSecAttrIsPermanent as String: true,
        kSecAttrApplicationTag as String: applicationTag(keyTag),
        kSecAttrAccessControl as String: accessControl,
      ],
    ]

    var keyError: Unmanaged<CFError>?
    guard let privateKey = SecKeyCreateRandomKey(attributes as CFDictionary, &keyError) else {
      // Explicit failure — never fall back to a software key (design doc §3).
      throw Exception(
        name: "HardwareKeyUnavailable",
        description: "The Secure Enclave refused to create the device key (ERR_HARDWARE_KEY_UNAVAILABLE)",
        code: "ERR_HARDWARE_KEY_UNAVAILABLE"
      )
    }

    guard
      let publicKey = SecKeyCopyPublicKey(privateKey),
      let publicExternal = SecKeyCopyExternalRepresentation(publicKey, &keyError) as Data?,
      publicExternal.count == 65,
      publicExternal[0] == 0x04
    else {
      _ = deleteKeyPair(keyTag: keyTag)
      throw Exception(
        name: "PublicKeyExportFailed",
        description: "Could not export the device public key",
        code: "ERR_SIGNING_FAILED"
      )
    }

    let x = publicExternal.subdata(in: 1..<33)
    let y = publicExternal.subdata(in: 33..<65)

    return [
      "publicKey": [
        "kty": "EC",
        "crv": "P-256",
        "x": base64Url(x),
        "y": base64Url(y),
      ],
      "info": [
        "backend": "secure-enclave",
        "hardwareBacked": true,
        "strongBox": false,
        "userAuthRequired": requireUserAuth,
      ],
    ]
  }

  // MARK: - Signing

  private func sign(keyTag: String, message: String, promptTitle: String) throws -> String {
    // `promptTitle` is used by the Android side (BiometricPrompt); iOS shows
    // its own system authentication UI for `.userPresence` keys.
    guard let privateKey = loadPrivateKey(keyTag: keyTag) else {
      throw Exception(
        name: "KeyNotFound",
        description: "No device key for tag '\(keyTag)'",
        code: "ERR_KEY_NOT_FOUND"
      )
    }
    guard let messageData = message.data(using: .utf8) else {
      throw Exception(
        name: "InvalidMessage",
        description: "Message is not valid UTF-8",
        code: "ERR_SIGNING_FAILED"
      )
    }

    var signError: Unmanaged<CFError>?
    // `.ecdsaSignatureMessageX962SHA256` hashes the message with SHA-256 and
    // signs inside the Secure Enclave. When the key was created with
    // `.userPresence`, iOS presents the system authentication UI here.
    guard
      let signature = SecKeyCreateSignature(
        privateKey,
        .ecdsaSignatureMessageX962SHA256,
        messageData as CFData,
        &signError
      ) as Data?
    else {
      throw Exception(
        name: "SigningFailed",
        description: "The Secure Enclave failed to sign (ERR_SIGNING_FAILED)",
        code: "ERR_SIGNING_FAILED"
      )
    }

    return base64Url(signature)
  }

  // MARK: - Storage

  private func loadPrivateKey(keyTag: String) -> SecKey? {
    var result: CFTypeRef?
    let status = SecItemCopyMatching(keyQuery(keyTag) as CFDictionary, &result)
    guard status == errSecSuccess else {
      return nil
    }
    return (result as! SecKey)
  }

  @discardableResult
  private func deleteKeyPair(keyTag: String) -> Bool {
    var query = keyQuery(keyTag)
    query.removeValue(forKey: kSecReturnRef as String)
    let status = SecItemDelete(query as CFDictionary)
    return status == errSecSuccess || status == errSecItemNotFound
  }

  private func userAuthFlags(keyTag: String) -> Bool {
    // The key is bound to user presence when created with `requireUserAuth`;
    // we record the requirement at creation time through the query attributes.
    var result: CFTypeRef?
    var query = keyQuery(keyTag)
    query[kSecReturnAttributes as String] = true
    guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess,
          let attributes = result as? [String: Any] else {
      return false
    }
    return attributes[kSecAttrAccessControl as String] != nil
  }

  private func base64Url(_ data: Data) -> String {
    return data.base64EncodedString()
      .replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }
}
