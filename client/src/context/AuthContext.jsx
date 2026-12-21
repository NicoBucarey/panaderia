import { useState, useEffect } from "react"
import { AUTH_SESSION_EXPIRED_EVENT } from "../services/api"
import { AuthContext } from "./auth-context"

export function AuthProvider({ children }) {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => Boolean(localStorage.getItem("authToken"))
  )
  const [sessionExpired, setSessionExpired] = useState(false)

  useEffect(() => {
    const handleSessionExpired = () => {
      localStorage.removeItem("authToken")
      setIsAuthenticated(false)
      setSessionExpired(true)
    }

    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, handleSessionExpired)

    return () => {
      window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, handleSessionExpired)
    }
  }, [])

  const logout = () => {
    localStorage.removeItem("authToken")
    setIsAuthenticated(false)
    setSessionExpired(false)
  }

  const login = () => {
    setIsAuthenticated(true)
    setSessionExpired(false)
  }

  return (
    <AuthContext.Provider value={{ isAuthenticated, sessionExpired, logout, login }}>
      {children}
    </AuthContext.Provider>
  )
}
