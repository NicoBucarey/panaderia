import { useContext } from "react"
import { Navigate } from "react-router-dom"
import { AuthContext } from "../context/auth-context"

function ProtectedRoute({ children }) {
  const { isAuthenticated, sessionExpired } = useContext(AuthContext)

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/admin/login"
        replace
        state={sessionExpired ? { sessionExpired: true } : undefined}
      />
    )
  }

  return children
}

export default ProtectedRoute
