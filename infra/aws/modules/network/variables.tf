variable "name_prefix" {
  type = string
}

variable "vpc_cidr" {
  type = string
}

variable "public_subnets" {
  type = map(object({
    az   = string
    cidr = string
  }))
}

variable "private_db_subnets" {
  type = map(object({
    az   = string
    cidr = string
  }))
}
