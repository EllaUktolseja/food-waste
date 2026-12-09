package services

import (
	"backend/database"
	"backend/dto"
	"backend/models"
	"backend/repositories"
	"backend/utils"
	"errors"
	"strings"
)

func normalizeAccountRole(value string) (models.UserRole, error) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "customer", "consumer":
		// "consumer" is retained as a legacy input alias only.
		return models.RoleCustomer, nil
	case "merchant":
		return models.RoleMerchant, nil
	default:
		return "", errors.New("invalid account role")
	}
}

func RegisterUser(req dto.RegisterRequest) error {
	role, err := normalizeAccountRole(req.Role)
	if err != nil {
		return err
	}

	email := strings.ToLower(strings.TrimSpace(req.Email))
	if email == "" {
		return errors.New("email is required")
	}

	exists, err := repositories.CheckEmailExists(email)
	if err != nil {
		return errors.New("failed to check existing account")
	}
	if exists {
		return errors.New("email already registered")
	}

	hashedPassword, err := utils.HashPassword(req.PasswordHash)
	if err != nil {
		return errors.New("failed to hash password")
	}

	tx := database.DB.Begin()
	if tx.Error != nil {
		return errors.New("failed to start registration")
	}

	user := models.User{
		FullName:     strings.TrimSpace(req.FullName),
		Email:        email,
		PasswordHash: hashedPassword,
		PhoneNumber:  strings.TrimSpace(req.PhoneNumber),
		Role:         role,
		IsVerified:   false,
	}

	if err := repositories.CreateUser(tx, &user); err != nil {
		tx.Rollback()
		return errors.New("failed to register user")
	}

	// Preserve the existing Merchant provisioning flow.
	if user.Role == models.RoleMerchant {
		business := models.Business{
			OwnerID:      user.ID,
			BusinessName: "Untitled Business",
			Description:  "",
			Category:     models.CategoryOther,
			LogoURL:      "",
			IsVerified:   false,
		}

		if err := repositories.CreateBusiness(tx, &business); err != nil {
			tx.Rollback()
			return errors.New("failed to create business")
		}

		location := models.BusinessLocation{
			BusinessID:  business.ID,
			Address:     "-",
			City:        "-",
			Province:    "-",
			PostalCode:  "",
			Latitude:    0,
			Longitude:   0,
			OpeningTime: "00:00:00",
			ClosingTime: "00:00:00",
		}

		if err := repositories.CreateBusinessLocation(tx, &location); err != nil {
			tx.Rollback()
			return errors.New("failed to create business location")
		}
	}

	if err := tx.Commit().Error; err != nil {
		tx.Rollback()
		return errors.New("failed to complete registration")
	}

	return nil
}

func LoginUser(req dto.LoginRequest) (dto.LoginResponse, error) {
	user, err := repositories.FindUserByEmail(strings.ToLower(strings.TrimSpace(req.Email)))
	if err != nil {
		return dto.LoginResponse{}, errors.New("invalid email or password")
	}

	if err := utils.ComparePassword(user.PasswordHash, req.Password); err != nil {
		return dto.LoginResponse{}, errors.New("invalid email or password")
	}

	// Normalize legacy "consumer" rows to the canonical "customer" role
	// before creating the JWT. CustomerOnly middleware therefore receives
	// the same role value for both old and newly registered accounts.
	role, err := normalizeAccountRole(string(user.Role))
	if err != nil {
		return dto.LoginResponse{}, errors.New("account has an unsupported role")
	}

	token, err := utils.GenerateJWT(user.ID, string(role))
	if err != nil {
		return dto.LoginResponse{}, errors.New("failed to generate token")
	}

	return dto.LoginResponse{
		Role:  string(role),
		Token: token,
	}, nil
}
