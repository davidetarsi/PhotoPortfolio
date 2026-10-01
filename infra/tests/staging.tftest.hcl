mock_provider "cloudflare" {
  mock_resource "cloudflare_r2_managed_domain" {
    defaults = {
      domain = "pub-mock.r2.dev"
    }
  }

  mock_resource "cloudflare_zero_trust_access_application" {
    defaults = {
      aud = "mock-access-aud"
    }
  }

  mock_resource "cloudflare_turnstile_widget" {
    defaults = {
      sitekey = "mock-turnstile-sitekey"
    }
  }
}

variables {
  account_id         = "0123456789abcdef0123456789abcdef"
  project_name       = "test-portfolio"
  access_team_domain = "test.cloudflareaccess.com"
  prod_hostname      = "portfolio.example.com"
  admin_emails       = ["admin@example.com"]
  enable_turnstile   = false
}

run "staging_disabled_by_default" {
  command = plan

  assert {
    condition     = length(cloudflare_r2_bucket.staging) == 0
    error_message = "The staging R2 bucket must not exist by default."
  }

  assert {
    condition     = length(cloudflare_r2_managed_domain.staging) == 0
    error_message = "The staging managed domain must not exist by default."
  }

  assert {
    condition     = length(cloudflare_zero_trust_access_application.staging) == 0
    error_message = "The staging Access application must not exist by default."
  }

  assert {
    condition = (
      output.bucket_staging == "" &&
      output.r2_public_url_staging == "" &&
      output.access_aud_staging == ""
    )
    error_message = "All staging outputs must be empty when staging is disabled."
  }

  assert {
    condition = (
      cloudflare_r2_bucket.messages_prod.name == "test-portfolio-messages" &&
      length(cloudflare_r2_bucket.messages_staging) == 0 &&
      output.bucket_messages_prod == "test-portfolio-messages" &&
      output.bucket_messages_staging == ""
    )
    error_message = "Production needs one private message bucket; staging needs none."
  }
}

run "staging_enabled_explicitly" {
  command = plan

  variables {
    enable_staging   = true
    staging_hostname = "portfolio-staging.example.workers.dev"
  }

  assert {
    condition = (
      length(cloudflare_r2_bucket.staging) == 1 &&
      length(cloudflare_r2_managed_domain.staging) == 1 &&
      length(cloudflare_zero_trust_access_application.staging) == 1
    )
    error_message = "Explicit staging must create exactly one instance of every staging resource."
  }

  assert {
    condition     = output.bucket_staging == "test-portfolio-staging"
    error_message = "The enabled staging bucket output must use the project suffix."
  }

  assert {
    condition = (
      length(cloudflare_r2_bucket.messages_staging) == 1 &&
      output.bucket_messages_staging == "test-portfolio-messages-staging" &&
      cloudflare_r2_managed_domain.prod.bucket_name == cloudflare_r2_bucket.prod.name &&
      cloudflare_r2_managed_domain.staging[0].bucket_name == cloudflare_r2_bucket.staging[0].name
    )
    error_message = "Staging needs its private message bucket; public domains stay on photos."
  }
}

run "reject_overlong_project_name" {
  command = plan
  variables { project_name = "abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstu" }
  expect_failures = [var.project_name]
}

run "reject_short_project_name" {
  command = plan
  variables { project_name = "ab" }
  expect_failures = [var.project_name]
}

run "reject_trailing_hyphen" {
  command = plan
  variables { project_name = "test-" }
  expect_failures = [var.project_name]
}
