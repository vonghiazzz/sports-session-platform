output "instance_id" {
  value = aws_instance.backend.id
}

output "database_identifier" {
  value = aws_db_instance.postgres.identifier
}

output "repository_name" {
  value = aws_ecr_repository.backend.name
}
