output "vpc_id" {
  value = aws_vpc.dev.id
}

output "public_subnet_ids" {
  value = { for key, subnet in aws_subnet.public : key => subnet.id }
}

output "private_db_subnet_ids" {
  value = { for key, subnet in aws_subnet.private_db : key => subnet.id }
}

output "app_security_group_id" {
  value = aws_security_group.app.id
}

output "db_security_group_id" {
  value = aws_security_group.db.id
}

output "db_subnet_group_name" {
  value = aws_db_subnet_group.dev.name
}
