module "network" {
  source = "../../modules/network"

  name_prefix = "sports-dev"
  vpc_cidr    = "10.20.0.0/16"

  public_subnets = {
    a = {
      az   = "ap-southeast-2a"
      cidr = "10.20.1.0/24"
    }
    b = {
      az   = "ap-southeast-2b"
      cidr = "10.20.2.0/24"
    }
  }

  private_db_subnets = {
    a = {
      az   = "ap-southeast-2a"
      cidr = "10.20.11.0/24"
    }
    b = {
      az   = "ap-southeast-2b"
      cidr = "10.20.12.0/24"
    }
  }
}
