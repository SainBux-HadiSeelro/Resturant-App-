-- Online website (POS_CLOUD=1) ki ghalat login koshishein. Sirf online website likhti hai, PC nahi,
-- is liye Turso sync me kabhi takrao nahi hota.
CREATE TABLE IF NOT EXISTS cloud_logins (
  username     TEXT PRIMARY KEY,
  fails        INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT
);
