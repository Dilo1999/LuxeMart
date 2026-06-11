package models

type Product struct {
	ID            int     `json:"id"`
	Name          string  `json:"name"`
	Description   string  `json:"description"`
	Price         float64 `json:"price"`
	OriginalPrice float64 `json:"originalPrice,omitempty"`
	Category      string  `json:"category"`
	Brand         string  `json:"brand"`
	Rating        float64 `json:"rating"`
	ReviewCount   int     `json:"reviewCount"`
	Stock         int     `json:"stock"`
	Badge         string  `json:"badge,omitempty"`
	Image         string  `json:"image"`
	Tags          []string `json:"tags"`
}
