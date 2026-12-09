variable "ami_id" {
  type = string
}

variable "public_subnet_id" {
  type = string
}

variable "app_security_group_id" {
  type = string
}

variable "db_security_group_id" {
  type = string
}

variable "db_subnet_group_name" {
  type = string
}

variable "runtime_role_name" {
  type = string
}

variable "instance_profile_name" {
  type = string
}
