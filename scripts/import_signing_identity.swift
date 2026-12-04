import Foundation
import Security

func check(_ status:OSStatus,_ action:String)throws {
    if status != errSecSuccess {throw NSError(domain:"WorkSpaceSigning",code:Int(status),userInfo:[NSLocalizedDescriptionKey:action+": "+(SecCopyErrorMessageString(status,nil) as String? ?? String(status))])}
}
do {
    guard CommandLine.arguments.count==3 else {throw NSError(domain:"WorkSpaceSigning",code:1,userInfo:[NSLocalizedDescriptionKey:"Expected PKCS12 and passphrase-file paths"])}
    let archive=try Data(contentsOf:URL(fileURLWithPath:CommandLine.arguments[1]))
    let passphrase=try String(contentsOfFile:CommandLine.arguments[2],encoding:.utf8)
    var keychain:SecKeychain?
    try check(SecKeychainCopyDefault(&keychain),"Open default keychain")
    var application:SecTrustedApplication?
    try check(SecTrustedApplicationCreateFromPath("/usr/bin/codesign",&application),"Identify codesign")
    var access:SecAccess?
    try check(SecAccessCreate("Work Space Local Signing" as CFString,[application!] as CFArray,&access),"Create signing-key access control")
    let options=[kSecImportExportPassphrase as String:passphrase,kSecImportExportKeychain as String:keychain!,kSecImportExportAccess as String:access!] as [String:Any]
    var imported:CFArray?
    try check(SecPKCS12Import(archive as CFData,options as CFDictionary,&imported),"Import code-signing identity")
    print("Signing identity imported; codesign is the trusted signing tool.")
} catch {fputs(error.localizedDescription+"\n",stderr);exit(1)}
