output "runtime_role_name" {
  value = aws_iam_role.runtime.name
}

output "instance_profile_name" {
  value = aws_iam_instance_profile.runtime.name
}
