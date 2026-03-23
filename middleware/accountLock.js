// middleware/accountLock.js
// Place at: autolab-backend/middleware/accountLock.js
// Checks if account is locked before allowing login

const accountLockCheck = async (user, res) => {
  if (user.isLocked) {
    const minutesLeft = Math.ceil((user.lockUntil - Date.now()) / 60000)
    return res.status(423).json({
      error: `Account locked due to too many failed attempts. Try again in ${minutesLeft} minute(s).`
    })
  }
  return null  // not locked — proceed
}

module.exports = { accountLockCheck }