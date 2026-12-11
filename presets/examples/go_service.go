package service

import (
	"context"
	"errors"
	"fmt"
	"strings"
)

var (
	ErrInvalidKey = errors.New("invalid item key")
	ErrNotFound   = errors.New("item not found")
)

type Store interface {
	Get(ctx context.Context, key string) (string, error)
}

func Lookup(ctx context.Context, store Store, key string) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", fmt.Errorf("lookup cancelled: %w", err)
	}
	trimmed := strings.TrimSpace(key)
	if trimmed == "" || len(trimmed) > 128 {
		return "", ErrInvalidKey
	}
	value, err := store.Get(ctx, trimmed)
	if err != nil {
		return "", fmt.Errorf("store get %q: %w", trimmed, err)
	}
	return value, nil
}
