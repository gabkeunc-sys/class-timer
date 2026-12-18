-- 관리자 계정 (아이디 admin)
INSERT INTO admins (email, password_hash) VALUES ('admin', 'scrypt$2JCkAY1Wr2nqc9cZpcOAfA$ZzGbbqKUXSM7dLSn604eEpzDl3IePYKb-ASs_yu-BSLrJkPp42PJ3CNOkhHL6h_EyRbdhBNIb7Wp175W4QKekQ')
ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash;
