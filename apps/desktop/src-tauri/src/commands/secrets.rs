use keyring::Entry;

const KEYCHAIN_SERVICE: &str = "all-the-things";

fn secret_account(plugin_id: &str, key: &str) -> Result<String, String> {
    let plugin_id = plugin_id.trim();
    let key = key.trim();
    if plugin_id.is_empty() {
        return Err("plugin_id must not be empty".into());
    }
    if key.is_empty() {
        return Err("secret key must not be empty".into());
    }
    Ok(format!("{}:{}", plugin_id, key))
}

pub(crate) fn read_secret_value(plugin_id: &str, key: &str) -> Result<Option<String>, String> {
    let account = secret_account(plugin_id, key)?;
    let entry = Entry::new(KEYCHAIN_SERVICE, &account)
        .map_err(|e| format!("failed to access OS keychain for '{}': {}", key, e))?;

    match entry.get_password() {
        Ok(value) => Ok(Some(value)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(format!("failed to read secret '{}': {}", key, e)),
    }
}

#[tauri::command]
pub fn secrets_get(plugin_id: String, key: String) -> Result<Option<String>, String> {
    read_secret_value(&plugin_id, &key)
}

#[tauri::command]
pub fn secrets_set(plugin_id: String, key: String, value: String) -> Result<(), String> {
    let account = secret_account(&plugin_id, &key)?;
    let entry = Entry::new(KEYCHAIN_SERVICE, &account)
        .map_err(|e| format!("failed to access OS keychain for '{}': {}", key, e))?;

    entry
        .set_password(&value)
        .map_err(|e| format!("failed to store secret '{}': {}", key, e))
}

#[tauri::command]
pub fn secrets_delete(plugin_id: String, key: String) -> Result<(), String> {
    let account = secret_account(&plugin_id, &key)?;
    let entry = Entry::new(KEYCHAIN_SERVICE, &account)
        .map_err(|e| format!("failed to access OS keychain for '{}': {}", key, e))?;

    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("failed to delete secret '{}': {}", key, e)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_scoped_secret_account() {
        assert_eq!(
            secret_account("services", "api_token").unwrap(),
            "services:api_token"
        );
        assert_eq!(
            secret_account(" services ", " api_token ").unwrap(),
            "services:api_token"
        );
    }

    #[test]
    fn rejects_empty_plugin_id_or_key() {
        assert!(secret_account("", "token").is_err());
        assert!(secret_account("   ", "token").is_err());
        assert!(secret_account("services", "").is_err());
        assert!(secret_account("services", "   ").is_err());
    }
}
