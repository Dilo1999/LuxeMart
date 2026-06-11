package server

import (
	"encoding/json"
	"math"
	"net/http"
	"sort"
	"strings"
	"sync"

	"shopapp/internal/data"
	"shopapp/internal/models"
)

const (
	sessionCookie  = "shop_session"
	shippingFreeAt = 100.0
	shippingCost   = 9.99
	taxRate        = 0.08
)

type Server struct {
	mu       sync.RWMutex
	sessions map[string]*models.Cart
	products []models.Product
}

func New() *Server {
	return &Server{
		sessions: make(map[string]*models.Cart),
		products: data.SampleProducts(),
	}
}

func (s *Server) RegisterRoutes(mux *http.ServeMux) {
	mux.HandleFunc("GET /api/products", s.handleProducts)
	mux.HandleFunc("GET /api/products/{id}", s.handleProductByID)
	mux.HandleFunc("GET /api/categories", s.handleCategories)
	mux.HandleFunc("GET /api/cart", s.handleGetCart)
	mux.HandleFunc("POST /api/cart/add", s.handleAddToCart)
	mux.HandleFunc("POST /api/cart/update", s.handleUpdateCart)
	mux.HandleFunc("POST /api/cart/remove", s.handleRemoveFromCart)
	mux.HandleFunc("POST /api/cart/clear", s.handleClearCart)
	mux.HandleFunc("POST /api/cart/checkout", s.handleCheckout)
}

func (s *Server) sessionID(r *http.Request) string {
	cookie, err := r.Cookie(sessionCookie)
	if err != nil || cookie.Value == "" {
		return ""
	}
	return cookie.Value
}

func (s *Server) cartFor(r *http.Request, w http.ResponseWriter) (*models.Cart, string) {
	id := s.sessionID(r)
	if id == "" {
		id = newSessionID()
		http.SetCookie(w, &http.Cookie{
			Name:     sessionCookie,
			Value:    id,
			Path:     "/",
			HttpOnly: true,
			SameSite: http.SameSiteLaxMode,
		})
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	cart, ok := s.sessions[id]
	if !ok {
		cart = models.NewCart()
		s.sessions[id] = cart
	}
	return cart, id
}

func (s *Server) handleCategories(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, data.Categories())
}

func (s *Server) handleProductByID(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	for _, p := range s.products {
		if itoa(p.ID) == id {
			writeJSON(w, p)
			return
		}
	}
	http.Error(w, "product not found", http.StatusNotFound)
}

func (s *Server) handleProducts(w http.ResponseWriter, r *http.Request) {
	q := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("q")))
	category := r.URL.Query().Get("category")
	sortBy := r.URL.Query().Get("sort")

	filtered := make([]models.Product, 0, len(s.products))
	for _, p := range s.products {
		if category != "" && category != "All" && p.Category != category {
			continue
		}
		if q != "" {
			haystack := strings.ToLower(p.Name + " " + p.Description + " " + p.Brand + " " + p.Category)
			if !strings.Contains(haystack, q) {
				continue
			}
		}
		filtered = append(filtered, p)
	}

	switch sortBy {
	case "price-asc":
		sort.Slice(filtered, func(i, j int) bool { return filtered[i].Price < filtered[j].Price })
	case "price-desc":
		sort.Slice(filtered, func(i, j int) bool { return filtered[i].Price > filtered[j].Price })
	case "rating":
		sort.Slice(filtered, func(i, j int) bool { return filtered[i].Rating > filtered[j].Rating })
	case "name":
		sort.Slice(filtered, func(i, j int) bool { return filtered[i].Name < filtered[j].Name })
	default:
		sort.Slice(filtered, func(i, j int) bool { return filtered[i].ID < filtered[j].ID })
	}

	writeJSON(w, filtered)
}

func (s *Server) handleGetCart(w http.ResponseWriter, r *http.Request) {
	cart, _ := s.cartFor(r, w)
	writeJSON(w, cartResponse(cart))
}

func (s *Server) handleAddToCart(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ProductID int `json:"productId"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}

	product, ok := s.findProduct(req.ProductID)
	if !ok {
		http.Error(w, "product not found", http.StatusNotFound)
		return
	}

	cart, _ := s.cartFor(r, w)
	cart.Add(product)
	writeJSON(w, cartResponse(cart))
}

func (s *Server) handleUpdateCart(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ProductID int `json:"productId"`
		Quantity  int `json:"quantity"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}

	cart, _ := s.cartFor(r, w)
	cart.SetQuantity(req.ProductID, req.Quantity)
	writeJSON(w, cartResponse(cart))
}

func (s *Server) handleRemoveFromCart(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ProductID int `json:"productId"`
	}
	if !decodeJSON(w, r, &req) {
		return
	}

	cart, _ := s.cartFor(r, w)
	cart.Remove(req.ProductID)
	writeJSON(w, cartResponse(cart))
}

func (s *Server) handleClearCart(w http.ResponseWriter, r *http.Request) {
	cart, _ := s.cartFor(r, w)
	cart.Clear()
	writeJSON(w, cartResponse(cart))
}

func (s *Server) handleCheckout(w http.ResponseWriter, r *http.Request) {
	cart, _ := s.cartFor(r, w)
	if cart.ItemCount() == 0 {
		http.Error(w, "cart is empty", http.StatusBadRequest)
		return
	}

	summary := cartSummary(cart)
	resp := map[string]any{
		"message":   "Order placed successfully! Thank you for shopping with LuxeMart.",
		"orderId":   newSessionID()[:8],
		"total":     summary.Total,
		"itemCount": cart.ItemCount(),
	}
	cart.Clear()
	writeJSON(w, resp)
}

func (s *Server) findProduct(id int) (models.Product, bool) {
	for _, p := range s.products {
		if p.ID == id {
			return p, true
		}
	}
	return models.Product{}, false
}

type cartItemResponse struct {
	ProductID int     `json:"productId"`
	Name      string  `json:"name"`
	Price     float64 `json:"price"`
	Image     string  `json:"image"`
	Brand     string  `json:"brand"`
	Quantity  int     `json:"quantity"`
	Subtotal  float64 `json:"subtotal"`
}

type cartSummaryResponse struct {
	Subtotal  float64            `json:"subtotal"`
	Shipping  float64            `json:"shipping"`
	Tax       float64            `json:"tax"`
	Total     float64            `json:"total"`
	ItemCount int                `json:"itemCount"`
	Items     []cartItemResponse `json:"items"`
}

func cartSummary(cart *models.Cart) cartSummaryResponse {
	subtotal := cart.Total()
	shipping := shippingCost
	if subtotal >= shippingFreeAt || subtotal == 0 {
		shipping = 0
	}
	tax := roundMoney(subtotal * taxRate)
	total := roundMoney(subtotal + shipping + tax)

	items := cart.Items()
	resp := cartSummaryResponse{
		Subtotal:  roundMoney(subtotal),
		Shipping:  roundMoney(shipping),
		Tax:       tax,
		Total:     total,
		ItemCount: cart.ItemCount(),
		Items:     make([]cartItemResponse, 0, len(items)),
	}
	for _, item := range items {
		resp.Items = append(resp.Items, cartItemResponse{
			ProductID: item.Product.ID,
			Name:      item.Product.Name,
			Price:     item.Product.Price,
			Image:     item.Product.Image,
			Brand:     item.Product.Brand,
			Quantity:  item.Quantity,
			Subtotal:  roundMoney(item.Product.Price * float64(item.Quantity)),
		})
	}
	return resp
}

func cartResponse(cart *models.Cart) cartSummaryResponse {
	return cartSummary(cart)
}

func roundMoney(v float64) float64 {
	return math.Round(v*100) / 100
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}

func decodeJSON(w http.ResponseWriter, r *http.Request, v any) bool {
	if err := json.NewDecoder(r.Body).Decode(v); err != nil {
		http.Error(w, "invalid request body", http.StatusBadRequest)
		return false
	}
	return true
}

func newSessionID() string {
	b := make([]byte, 16)
	for i := range b {
		b[i] = byte(97 + (i*7)%26)
	}
	return string(b)
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var digits []byte
	for n > 0 {
		digits = append([]byte{byte('0' + n%10)}, digits...)
		n /= 10
	}
	return string(digits)
}
