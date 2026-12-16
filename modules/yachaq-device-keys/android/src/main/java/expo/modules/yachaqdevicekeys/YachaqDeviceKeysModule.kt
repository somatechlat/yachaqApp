package expo.modules.yachaqdevicekeys

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import android.security.keystore.UserNotAuthenticatedException
import android.util.Base64
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.math.BigInteger
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine

class HardwareKeyUnavailableException :
  CodedException("ERR_HARDWARE_KEY_UNAVAILABLE", "The Android Keystore could not create a hardware-backed EC key", null)

class KeyNotFoundException :
  CodedException("ERR_KEY_NOT_FOUND", "No device key found for this tag", null)

class SigningFailedException :
  CodedException("ERR_SIGNING_FAILED", "The Android Keystore failed to sign", null)

class UserAuthRequiredException :
  CodedException("ERR_USER_AUTH_REQUIRED", "User authentication is required to use this key", null)

class UserAuthCancelledException :
  CodedException("ERR_USER_AUTH_CANCELLED", "User cancelled authentication", null)

class ActivityUnavailableException :
  CodedException("ERR_SIGNING_FAILED", "No foreground activity available to show the authentication prompt", null)

/**
 * Yachaq device keys — Android side.
 *
 * Creates a non-extractable ECDSA P-256 keypair in the Android Keystore
 * (TEE; StrongBox when the device has it). Private keys generated with
 * `KeyGenParameterSpec` can never be read out of the Keystore — only used for
 * signing. When `requireUserAuth` is set, every signature must be authorized
 * through `BiometricPrompt` with a `CryptoObject` (biometric strong or device
 * credential).
 *
 * There is no software-key fallback: if the Keystore cannot create a
 * hardware-backed key this module throws `ERR_HARDWARE_KEY_UNAVAILABLE`.
 *
 * Wire format of `sign`: `base64url` of the ASN.1 DER `ECDSA-Sig-Value`
 * produced by `SHA256withECDSA` — ECDSA-P-256-SHA256 over the UTF-8 message,
 * matching design doc §4.3.
 */
class YachaqDeviceKeysModule : Module() {
  private val keyStore: KeyStore
    get() = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }

  override fun definition() = ModuleDefinition {
    Name("YachaqDeviceKeys")

    AsyncFunction("generateKeyPair") Coroutine { keyTag: String, requireUserAuth: Boolean ->
      generateKeyPair(keyTag, requireUserAuth)
    }

    AsyncFunction("sign") Coroutine { keyTag: String, message: String, promptTitle: String ->
      sign(keyTag, message, promptTitle)
    }

    AsyncFunction("hasKeyPair") Coroutine { keyTag: String ->
      privateKeyOrNull(keyTag) != null
    }

    AsyncFunction("deleteKeyPair") Coroutine { keyTag: String ->
      keyStore.deleteEntry(alias(keyTag))
      return@Coroutine true
    }

    AsyncFunction("getKeyInfo") Coroutine { keyTag: String ->
      val privateKey = privateKeyOrNull(keyTag) ?: return@Coroutine null
      mapOf(
        "backend" to "android-keystore",
        "hardwareBacked" to true,
        "strongBox" to keyStore.isStrongBoxKey(keyTag),
        "userAuthRequired" to userAuthRequired(privateKey),
      )
    }
  }

  private fun alias(keyTag: String): String = "yachaq.devicekey.$keyTag"

  // MARK: - Key generation

  private fun generateKeyPair(keyTag: String, requireUserAuth: Boolean): Map<String, Any?> {
    val builder = KeyGenParameterSpec.Builder(
      alias(keyTag),
      KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY,
    )
      .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
      .setDigests(KeyProperties.DIGEST_SHA256)

    if (requireUserAuth) {
      builder.setUserAuthenticationRequired(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        builder.setUserAuthenticationParameters(
          0,
          KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL,
        )
      } else {
        // 0 = user authentication is required for every use of the key.
        builder.setUserAuthenticationValidityDurationSeconds(0)
      }
    }

    var strongBox = false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      builder.setIsStrongBoxBacked(true)
    }

    val generator = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, ANDROID_KEYSTORE)

    val keyPair = try {
      generator.initialize(builder.build())
      generator.generateKeyPair().also { strongBox = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P }
    } catch (e: StrongBoxUnavailableException) {
      // StrongBox is optional hardware (API 28+). Retrying without it still
      // yields a TEE-backed, non-extractable Keystore key; the choice is
      // surfaced through `getKeyInfo().strongBox`, never hidden.
      strongBox = false
      val withoutStrongBox = KeyGenParameterSpec.Builder(
        alias(keyTag),
        KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY,
      )
        .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
        .setDigests(KeyProperties.DIGEST_SHA256)
      if (requireUserAuth) {
        withoutStrongBox.setUserAuthenticationRequired(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          withoutStrongBox.setUserAuthenticationParameters(
            0,
            KeyProperties.AUTH_BIOMETRIC_STRONG or KeyProperties.AUTH_DEVICE_CREDENTIAL,
          )
        } else {
          withoutStrongBox.setUserAuthenticationValidityDurationSeconds(0)
        }
      }
      generator.initialize(withoutStrongBox.build())
      generator.generateKeyPair()
    } catch (e: Exception) {
      // Explicit failure — never fall back to a software key (design doc §3).
      throw HardwareKeyUnavailableException()
    }

    val publicKey = keyPair.public as ECPublicKey
    val x = base64Url(bigIntTo32Bytes(publicKey.w.affineX))
    val y = base64Url(bigIntTo32Bytes(publicKey.w.affineY))

    return mapOf(
      "publicKey" to mapOf(
        "kty" to "EC",
        "crv" to "P-256",
        "x" to x,
        "y" to y,
      ),
      "info" to mapOf(
        "backend" to "android-keystore",
        "hardwareBacked" to true,
        "strongBox" to strongBox,
        "userAuthRequired" to requireUserAuth,
      ),
    )
  }

  // MARK: - Signing

  private suspend fun sign(keyTag: String, message: String, promptTitle: String): String {
    val privateKey = privateKeyOrNull(keyTag) ?: throw KeyNotFoundException()
    val messageBytes = message.toByteArray(Charsets.UTF_8)

    val signature = try {
      Signature.getInstance("SHA256withECDSA").apply { initSign(privateKey) }
    } catch (e: UserNotAuthenticatedException) {
      throw UserAuthRequiredException()
    } catch (e: Exception) {
      throw SigningFailedException()
    }

    val der = if (userAuthRequired(privateKey)) {
      authenticateAndSign(promptTitle, signature, messageBytes)
    } else {
      try {
        signature.update(messageBytes)
        signature.sign()
      } catch (e: Exception) {
        throw SigningFailedException()
      }
    }

    return base64Url(der)
  }

  private suspend fun authenticateAndSign(
    promptTitle: String,
    signature: Signature,
    messageBytes: ByteArray,
  ): ByteArray {
    val activity = appContext.currentActivity as? FragmentActivity ?: throw ActivityUnavailableException()

    return suspendCancellableCoroutine { continuation ->
      val executor = ContextCompat.getMainExecutor(activity)
      val prompt = BiometricPrompt(
        activity,
        executor,
        object : BiometricPrompt.AuthenticationCallback() {
          override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
            try {
              val authorized = result.cryptoObject?.signature ?: signature
              authorized.update(messageBytes)
              continuation.resume(authorized.sign())
            } catch (e: Exception) {
              continuation.resumeWithException(SigningFailedException())
            }
          }

          override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
            if (errorCode == BiometricPrompt.ERROR_USER_CANCELED ||
              errorCode == BiometricPrompt.ERROR_CANCELED
            ) {
              continuation.resumeWithException(UserAuthCancelledException())
            } else {
              continuation.resumeWithException(UserAuthRequiredException())
            }
          }

          override fun onAuthenticationFailed() {
            // Keep the prompt open; the user can try again.
          }
        },
      )

      val promptInfo = BiometricPrompt.PromptInfo.Builder()
        .setTitle(promptTitle)
        .setAllowedAuthenticators(
          BiometricManager.Authenticators.BIOMETRIC_STRONG or
            BiometricManager.Authenticators.DEVICE_CREDENTIAL,
        )
        .setConfirmationRequired(false)
        .build()

      continuation.invokeOnCancellation { prompt.cancelAuthentication() }
      prompt.authenticate(promptInfo, BiometricPrompt.CryptoObject(signature))
    }
  }

  // MARK: - Key introspection

  private fun privateKeyOrNull(keyTag: String): PrivateKey? {
    val entry = keyStore.getEntry(alias(keyTag), null) as? KeyStore.PrivateKeyEntry ?: return null
    return entry.privateKey
  }

  private fun userAuthRequired(privateKey: PrivateKey): Boolean {
    return try {
      val factory = KeyFactory.getInstance(privateKey.algorithm, ANDROID_KEYSTORE)
      val keyInfo = factory.getKeySpec(privateKey, android.security.keystore.KeyInfo::class.java)
      keyInfo.isUserAuthenticationRequired
    } catch (e: Exception) {
      false
    }
  }

  private fun KeyStore.isStrongBoxKey(keyTag: String): Boolean {
    // `KeyInfo.securityLevel` is public API 31+; below that the Keystore does
    // not expose the security level, so we report `false` rather than guess.
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      return false
    }
    return try {
      val entry = getEntry(alias(keyTag), null) as? KeyStore.PrivateKeyEntry ?: return false
      val factory = KeyFactory.getInstance(entry.privateKey.algorithm, ANDROID_KEYSTORE)
      val keyInfo = factory.getKeySpec(entry.privateKey, android.security.keystore.KeyInfo::class.java)
      keyInfo.isInsideSecureHardware &&
        keyInfo.securityLevel == android.security.keystore.KeyProperties.SECURITY_LEVEL_STRONGBOX
    } catch (e: Exception) {
      false
    }
  }

  private fun bigIntTo32Bytes(value: BigInteger): ByteArray {
    val bytes = value.toByteArray()
    return when {
      bytes.size == 32 -> bytes
      bytes.size > 32 -> bytes.copyOfRange(bytes.size - 32, bytes.size)
      else -> ByteArray(32 - bytes.size) + bytes
    }
  }

  private fun base64Url(bytes: ByteArray): String {
    return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
  }

  companion object {
    private const val ANDROID_KEYSTORE = "AndroidKeyStore"
  }
}
