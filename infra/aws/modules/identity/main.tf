resource "aws_iam_role" "runtime" {
  name = "sports-dev-ec2-runtime"
  path = "/"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ec2.amazonaws.com" }
    }]
  })

  tags = {
    Name = "sports-dev-ec2-runtime"
  }
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.runtime.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "runtime" {
  name = "sports-dev-ec2-runtime"
  role = aws_iam_role.runtime.name

  tags = {
    Name = "sports-dev-ec2-runtime"
  }
}
