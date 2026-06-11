package models

import "sort"

type CartItem struct {
	Product  Product
	Quantity int
}

type Cart struct {
	items map[int]*CartItem
}

func NewCart() *Cart {
	return &Cart{items: make(map[int]*CartItem)}
}

func (c *Cart) Add(product Product) {
	if item, ok := c.items[product.ID]; ok {
		item.Quantity++
		return
	}
	c.items[product.ID] = &CartItem{Product: product, Quantity: 1}
}

func (c *Cart) Remove(productID int) {
	delete(c.items, productID)
}

func (c *Cart) SetQuantity(productID, quantity int) {
	item, ok := c.items[productID]
	if !ok {
		return
	}
	if quantity <= 0 {
		delete(c.items, productID)
		return
	}
	item.Quantity = quantity
}

func (c *Cart) Items() []CartItem {
	items := make([]CartItem, 0, len(c.items))
	for _, item := range c.items {
		items = append(items, *item)
	}
	sort.Slice(items, func(i, j int) bool {
		return items[i].Product.ID < items[j].Product.ID
	})
	return items
}

func (c *Cart) Total() float64 {
	var total float64
	for _, item := range c.items {
		total += item.Product.Price * float64(item.Quantity)
	}
	return total
}

func (c *Cart) ItemCount() int {
	var count int
	for _, item := range c.items {
		count += item.Quantity
	}
	return count
}

func (c *Cart) Clear() {
	c.items = make(map[int]*CartItem)
}
