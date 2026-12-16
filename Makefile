.DEFAULT_GOAL := help

DEV = docker compose $(if $(wildcard .env),--env-file .env) --env-file apps/api/.env.local -f docker-compose.dev.yml
PROD = docker compose --parallel 1 -f docker-compose.prod.yml

unexport SMTP_HOST SMTP_PORT SMTP_SECURE SMTP_USER SMTP_PASSWORD MAIL_FROM

.PHONY: help init dev prod down dev-down prod-down

help:
	@printf '%s\n' 'make init      Create missing env files' 'make dev       Start dev with hot reload' 'make prod      Start production builds locally' 'make dev-down  Stop dev' 'make prod-down Stop prod' 'make down      Stop both and keep data'

init: .env apps/api/.env.local apps/admin/.env.local apps/merchant/.env.local

.env:
	cp .env.example $@

apps/api/.env.local apps/admin/.env.local apps/merchant/.env.local:
	cp $(@D)/.env.example $@

ifeq ($(filter down,$(MAKECMDGOALS)),)
dev: .env apps/api/.env.local apps/admin/.env.local apps/merchant/.env.local
	$(DEV) up --build --watch

prod: .env apps/api/.env.local
	$(PROD) --env-file apps/api/.env.local --env-file .env up -d --build --remove-orphans --wait
else
dev: dev-down
prod: prod-down
endif

dev-down:
	@if [ -f apps/api/.env.local ]; then $(DEV) down; fi

prod-down:
	@if [ -f .env ]; then $(PROD) --env-file .env down; fi

ifeq ($(filter dev prod,$(MAKECMDGOALS)),)
down: dev-down prod-down
endif
