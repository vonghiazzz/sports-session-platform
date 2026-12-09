resource "aws_ecr_repository" "backend" {
  name                 = "sports-dev-backend"
  image_tag_mutability = "IMMUTABLE"
  force_delete         = false

  encryption_configuration {
    encryption_type = "AES256"
  }

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_iam_role_policy" "ecr_pull" {
  name = "sports-dev-ecr-pull"
  role = var.runtime_role_name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"]
        Resource = "*"
      },
      {
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:BatchGetImage",
          "ecr:GetDownloadUrlForLayer"
        ]
        Resource = aws_ecr_repository.backend.arn
      }
    ]
  })
}

resource "aws_instance" "backend" {
  ami                         = var.ami_id
  instance_type               = "t3.small"
  subnet_id                   = var.public_subnet_id
  vpc_security_group_ids      = [var.app_security_group_id]
  iam_instance_profile        = var.instance_profile_name
  associate_public_ip_address = true
  monitoring                  = false

  credit_specification {
    cpu_credits = "standard"
  }

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
    instance_metadata_tags      = "disabled"
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = 20
    encrypted             = true
    delete_on_termination = true
  }

  tags = {
    Name = "sports-dev-backend"
  }

  volume_tags = {
    Name = "sports-dev-backend-root"
  }
}

resource "aws_db_instance" "postgres" {
  identifier                   = "sports-dev-postgres"
  engine                       = "postgres"
  engine_version               = "17.12"
  engine_lifecycle_support     = "open-source-rds-extended-support-disabled"
  instance_class               = "db.t4g.micro"
  allocated_storage            = 20
  storage_type                 = "gp3"
  storage_encrypted            = true
  max_allocated_storage        = 0
  db_name                      = "sports_dev"
  username                     = "sports_admin"
  manage_master_user_password  = true
  port                         = 5432
  db_subnet_group_name         = var.db_subnet_group_name
  vpc_security_group_ids       = [var.db_security_group_id]
  parameter_group_name         = "default.postgres17"
  availability_zone            = "ap-southeast-2a"
  multi_az                     = false
  publicly_accessible          = false
  backup_retention_period      = 1
  delete_automated_backups     = true
  deletion_protection          = true
  skip_final_snapshot          = true
  auto_minor_version_upgrade   = false
  monitoring_interval          = 0
  performance_insights_enabled = false
  copy_tags_to_snapshot        = true
  apply_immediately            = false

  tags = {
    Name = "sports-dev-postgres"
  }
}
