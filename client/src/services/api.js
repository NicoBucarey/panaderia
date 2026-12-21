/**
 * API Service - Comunicación con el Backend
 * 
 * Este archivo centraliza todas las solicitudes HTTP hacia el servidor
 * en http://localhost:5000 (desarrollo) o la URL de producción
 */

export const API_URL = import.meta.env.VITE_API_URL ?? (
  import.meta.env.DEV ? "http://localhost:5000" : ""
)

export const AUTH_SESSION_EXPIRED_EVENT = "auth:session-expired"

async function parseResponse(request, { fallbackMessage, networkMessage, allowEmpty = false }) {
  let response
  let responseText

  try {
    response = await request
    if (response.status === 401 && typeof window !== "undefined") {
      window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED_EVENT))
    }
    responseText = await response.text()
  } catch {
    throw new Error(networkMessage || "No se pudo conectar con el servidor. Verificá tu conexión e intentá nuevamente.")
  }

  let data
  let isJson = false
  if (responseText.trim()) {
    try {
      data = JSON.parse(responseText)
      isJson = true
    } catch {
      data = undefined
    }
  }

  const isHtml = response.headers.get("content-type")?.includes("text/html")
    || /^\s*</.test(responseText)
  const serverMessage = data && typeof data === "object"
    ? [data.error, data.message].find((message) => typeof message === "string" && message.trim())
    : null

  if (!response.ok) {
    const message = serverMessage
      || (isHtml
        ? `${fallbackMessage} El servidor devolvió una respuesta inesperada.`
        : fallbackMessage)
    const error = new Error(`${message} (HTTP ${response.status})`)
    error.status = response.status
    throw error
  }

  if (!responseText.trim() && allowEmpty) {
    return null
  }

  if (!isJson) {
    const message = isHtml
      ? `${fallbackMessage} El servidor devolvió una respuesta HTML inesperada.`
      : "El servidor devolvió una respuesta no válida."
    throw new Error(`${message} (HTTP ${response.status})`)
  }

  return data
}

/**
 * PRODUCTOS - Rutas públicas (sin autenticación)
 */

/**
 * Obtener productos
 * GET /api/products
 */
export const fetchProducts = async ({ includeUnavailable = false } = {}) => {
  try {
    const url = new URL(`${API_URL}/api/products`, window.location.origin)

    if (includeUnavailable) {
      url.searchParams.set("includeUnavailable", "true")
    }

    const response = await fetch(url)
    
    if (!response.ok) {
      throw new Error(`Error ${response.status}: No se pudieron obtener los productos`)
    }
    
    const data = await response.json()
    return data
  } catch (error) {
    console.error("Error en fetchProducts:", error)
    throw error
  }
}

/**
 * Obtener un producto específico por ID
 * GET /api/products/:id
 */
export const fetchProductById = async (id) => {
  try {
    const response = await fetch(`${API_URL}/api/products/${id}`)
    
    if (!response.ok) {
      throw new Error(`Error ${response.status}: Producto no encontrado`)
    }
    
    const data = await response.json()
    return data
  } catch (error) {
    console.error(`Error en fetchProductById(${id}):`, error)
    throw error
  }
}

/**
 * AUTENTICACIÓN
 */

/**
 * Login del administrador
 * POST /api/auth/login
 * @param {string} email - Email del admin
 * @param {string} password - Contraseña del admin
 * @returns {Object} { token, user }
 */
export const loginAdmin = async (email, password) => {
  try {
    const response = await fetch(`${API_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ email, password })
    })
    
    const data = await response.json()
    
    if (!response.ok) {
      throw new Error(data.error || "Error en login")
    }
    
    // Guardar token en localStorage para futuras peticiones autenticadas
    if (data.token) {
      localStorage.setItem("authToken", data.token)
    }
    
    return data
  } catch (error) {
    console.error("Error en loginAdmin:", error)
    throw error
  }
}

/**
 * Logout - limpiar token del localStorage
 */
export const logoutAdmin = () => {
  localStorage.removeItem("authToken")
}

/**
 * PRODUCTOS - Rutas privadas (requieren autenticación)
 * Todas estas requieren el token JWT
 */

/**
 * Crear un nuevo producto
 * POST /api/products
 */
export const createProduct = async (productData) => {
  try {
    const token = localStorage.getItem("authToken")
    
    if (!token) {
      throw new Error("No hay sesión activa")
    }
    
    const request = fetch(`${API_URL}/api/products`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(productData)
    })
    
    return await parseResponse(request, {
      fallbackMessage: "No se pudo crear el producto.",
    })
  } catch (error) {
    console.error("Error en createProduct:", error)
    throw error
  }
}

/**
 * Actualizar un producto existente
 * PUT /api/products/:id
 */
export const updateProduct = async (id, productData) => {
  try {
    const token = localStorage.getItem("authToken")
    
    if (!token) {
      throw new Error("No hay sesión activa")
    }
    
    const request = fetch(`${API_URL}/api/products/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(productData)
    })
    
    return await parseResponse(request, {
      fallbackMessage: "No se pudo actualizar el producto.",
    })
  } catch (error) {
    console.error(`Error en updateProduct(${id}):`, error)
    throw error
  }
}

/**
 * Eliminar un producto
 * DELETE /api/products/:id
 */
export const deleteProduct = async (id) => {
  try {
    const token = localStorage.getItem("authToken")
    
    if (!token) {
      throw new Error("No hay sesión activa")
    }
    
    const request = fetch(`${API_URL}/api/products/${id}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    })

    await parseResponse(request, {
      fallbackMessage: "No se pudo eliminar el producto.",
      allowEmpty: true,
    })
    
    return { success: true }
  } catch (error) {
    console.error(`Error en deleteProduct(${id}):`, error)
    throw error
  }
}

/**
 * Obtener el token actual del localStorage
 */
export const getAuthToken = () => {
  return localStorage.getItem("authToken")
}

/**
 * Verificar si hay sesión activa
 */
export const isAuthenticated = () => {
  return !!localStorage.getItem("authToken")
}

/**
 * CATEGORÍAS - Rutas públicas
 */

/**
 * Obtener todas las categorías
 * GET /api/categories
 */
export const fetchCategories = async () => {
  try {
    const response = await fetch(`${API_URL}/api/categories`)
    
    if (!response.ok) {
      throw new Error(`Error ${response.status}: No se pudieron obtener las categorías`)
    }
    
    const data = await response.json()
    return data
  } catch (error) {
    console.error("Error en fetchCategories:", error)
    throw error
  }
}

/**
 * CATEGORÍAS - Rutas privadas (requieren autenticación)
 */

/**
 * Crear una nueva categoría
 * POST /api/categories
 */
export const createCategory = async (name) => {
  try {
    const token = localStorage.getItem("authToken")
    
    if (!token) {
      throw new Error("No hay sesión activa")
    }
    
    const request = fetch(`${API_URL}/api/categories`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ name })
    })

    return await parseResponse(request, {
      fallbackMessage: "No se pudo crear la categoría.",
    })
  } catch (error) {
    console.error("Error en createCategory:", error)
    throw error
  }
}

/**
 * Actualizar una categoría
 * PUT /api/categories/:id
 */
export const updateCategory = async (id, name) => {
  try {
    const token = localStorage.getItem("authToken")
    
    if (!token) {
      throw new Error("No hay sesión activa")
    }
    
    const request = fetch(`${API_URL}/api/categories/${id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify({ name })
    })

    return await parseResponse(request, {
      fallbackMessage: "No se pudo actualizar la categoría.",
    })
  } catch (error) {
    console.error(`Error en updateCategory(${id}):`, error)
    throw error
  }
}

/**
 * Eliminar una categoría
 * DELETE /api/categories/:id
 */
export const deleteCategory = async (id) => {
  try {
    const token = localStorage.getItem("authToken")
    
    if (!token) {
      throw new Error("No hay sesión activa")
    }
    
    const request = fetch(`${API_URL}/api/categories/${id}`, {
      method: "DELETE",
      headers: {
        "Authorization": `Bearer ${token}`
      }
    })

    await parseResponse(request, {
      fallbackMessage: "No se pudo eliminar la categoría.",
      allowEmpty: true,
    })
    
    return { success: true }
  } catch (error) {
    console.error(`Error en deleteCategory(${id}):`, error)
    throw error
  }
}

/**
 * UPLOAD - Subir imágenes
 */

/**
 * Subir una imagen
 * POST /api/upload
 * @param {File} file - Archivo de imagen
 * @returns {Object} { success, url, filename }
 */
export const uploadImage = async (file) => {
  try {
    const token = localStorage.getItem("authToken")

    if (!token) {
      throw new Error("No hay sesión activa")
    }

    const formData = new FormData()
    formData.append("image", file)

    const request = fetch(`${API_URL}/api/upload`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`
      },
      body: formData
      // No incluir Content-Type para que el navegador defina el boundary multipart/form-data.
    })

    return await parseResponse(request, {
      fallbackMessage: "No se pudo subir la imagen. Intentá nuevamente.",
      networkMessage: "No se pudo subir la imagen. Verificá tu conexión e intentá nuevamente.",
    })
  } catch (error) {
    console.error("Error en uploadImage:", error)
    throw error
  }
}
