import Foundation
import SQLite3
import Security

struct Job: Codable, Identifiable, Hashable {
  let id: Int
  let site, address, task, start, status, instruction: String
}
struct Note: Codable, Identifiable {
  var id = UUID().uuidString
  let job: Int
  let text: String
}
struct Snapshot: Codable {
  var scope = ""
  var jobs: [Job] = []
  var notes: [Note] = []
  var updated: Date?
}
enum Problem: Error { case disk, session, network, account }

struct Storage {
  static func withDB<T>(_ f: (OpaquePointer) throws -> T) throws -> T {
    var folder = try FileManager.default.url(
      for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try folder.setResourceValues(values)
    let file = folder.appendingPathComponent("field.sqlite")
    var handle: OpaquePointer?
    guard sqlite3_open(file.path, &handle) == SQLITE_OK, let db = handle else {
      sqlite3_close(handle)
      throw Problem.disk
    }
    defer { sqlite3_close(db) }
    try FileManager.default.setAttributes(
      [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication],
      ofItemAtPath: file.path)
    guard
      sqlite3_exec(
        db, "CREATE TABLE IF NOT EXISTS cache(id INTEGER PRIMARY KEY,body BLOB NOT NULL)", nil, nil,
        nil) == SQLITE_OK
    else { throw Problem.disk }
    return try f(db)
  }
  static func read() throws -> Snapshot {
    try withDB { db in
      var stmt: OpaquePointer?
      defer { sqlite3_finalize(stmt) }
      guard sqlite3_prepare_v2(db, "SELECT body FROM cache WHERE id=1", -1, &stmt, nil) == SQLITE_OK
      else { throw Problem.disk }
      let status = sqlite3_step(stmt)
      if status == SQLITE_DONE { return Snapshot() }
      guard status == SQLITE_ROW, let bytes = sqlite3_column_blob(stmt, 0) else {
        throw Problem.disk
      }
      return try JSONDecoder().decode(
        Snapshot.self, from: Data(bytes: bytes, count: Int(sqlite3_column_bytes(stmt, 0))))
    }
  }
  static func save(_ value: Snapshot) throws {
    let data = try JSONEncoder().encode(value)
    try withDB { db in
      var stmt: OpaquePointer?
      defer { sqlite3_finalize(stmt) }
      guard
        sqlite3_prepare_v2(db, "INSERT OR REPLACE INTO cache VALUES(1,?)", -1, &stmt, nil)
          == SQLITE_OK
      else { throw Problem.disk }
      try data.withUnsafeBytes { bytes in
        guard
          sqlite3_bind_blob(
            stmt, 1, bytes.baseAddress, Int32(bytes.count),
            unsafeBitCast(-1, to: sqlite3_destructor_type.self)) == SQLITE_OK,
          sqlite3_step(stmt) == SQLITE_DONE
        else { throw Problem.disk }
      }
    }
  }
  static let key: [String: Any] = [
    kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "ca.plenum.field",
    kSecAttrAccount as String: "session",
  ]
  static func token() -> String? {
    var q = key
    q[kSecReturnData as String] = true
    var result: CFTypeRef?
    guard SecItemCopyMatching(q as CFDictionary, &result) == errSecSuccess, let d = result as? Data
    else { return nil }
    return String(data: d, encoding: .utf8)
  }
  static func store(_ token: String?) throws {
    let status = SecItemDelete(key as CFDictionary)
    guard status == errSecSuccess || status == errSecItemNotFound else { throw Problem.disk }
    if let token {
      var q = key
      q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
      q[kSecValueData as String] = Data(token.utf8)
      guard SecItemAdd(q as CFDictionary, nil) == errSecSuccess else { throw Problem.disk }
    }
  }
}
