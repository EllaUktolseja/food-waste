package middlewares

import (
	"backend/models"
	"net/http"

	"github.com/gin-gonic/gin"
)

func MerchantOnly() gin.HandlerFunc {
	return func(c *gin.Context) {
		role := c.MustGet("role").(string)
		if role != string(models.RoleMerchant) {
			c.JSON(http.StatusForbidden, gin.H{
				"error": "Only merchant can access this endpoint",
			})
			c.Abort()
			return
		}
		c.Next()
	}
}

func CustomerOnly() gin.HandlerFunc {
	return func(c *gin.Context) {
		role := c.MustGet("role").(string)
		// Accept the previous "consumer" claim for sessions issued by older builds.
		// New registrations and newly issued JWTs always use the canonical "customer" role.
		if role != string(models.RoleCustomer) && role != "consumer" {
			c.JSON(http.StatusForbidden, gin.H{
				"error": "Only customer can access this endpoint",
			})
			c.Abort()
			return
		}
		c.Next()
	}
}
