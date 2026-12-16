require 'json'

Pod::Spec.new do |s|
  s.name           = 'YachaqDeviceKeys'
  s.version        = '1.0.0'
  s.summary        = 'Non-extractable ECDSA P-256 device keys (Secure Enclave) for Yachaq'
  s.description    = 'Creates and uses non-extractable ECDSA P-256 device keys in the iOS Secure Enclave.'
  s.license        = 'MIT'
  s.author         = 'Yachaq'
  s.homepage       = 'https://yachaq.ai'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,swift}'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
