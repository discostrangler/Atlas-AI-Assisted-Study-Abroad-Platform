from app.core.security import verify_password

if not verify_password(request.password, user.password_hash):
    raise HTTPException(status_code=401, detail="Invalid credentials")