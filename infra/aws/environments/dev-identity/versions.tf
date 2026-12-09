terraform {
  required_version = "= 1.17.3"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "= 6.43.0"
    }
  }
}

variable "target_account_id" {
  description = "Expected DEV account, supplied locally from independently verified CLI profile."
  type        = string
  sensitive   = true

  validation {
    condition     = can(regex("^[0-9]{12}$", var.target_account_id))
    error_message = "Supply the expected 12-digit AWS account ID locally."
  }
}

provider "aws" {
  region              = "ap-southeast-2"
  profile             = "sports-terraform-smoke"
  allowed_account_ids = [var.target_account_id]

  default_tags {
    tags = {
      Project     = "sports-session-platform"
      Environment = "dev"
      Purpose     = "aws-lab"
      ManagedBy   = "terraform"
    }
  }
}
