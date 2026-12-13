@zone:dashboard @task:131
Feature: Production smoke check
  As the owner
  I want the deployed app checked after every deploy of main
  So that a broken deploy shows up as a red run, not as a customer's complaint

  # Runs only on `main` deploys (deploy.yml, E2E_TAGS="@prod-smoke"), against the production URL, as the standing
  # test account (repository secrets SMOKE_EMAIL and SMOKE_PASSWORD). Its workspace holds the demo data, seeded once
  # by `seed:demo --deploy`. Read-only on purpose: production keeps every row, so the check opens pages and
  # writes nothing. Excluded from every other run (playwright.config.ts). Locally: seed an account, then
  # SMOKE_EMAIL=… SMOKE_PASSWORD=… E2E_TAGS=@prod-smoke pnpm --filter @repo/e2e test.
  @prod-smoke
  Scenario: The test account walks from the dashboard to a project's readings, then logs out
    Given I am signed in as the production test account
    When I open "/dashboard"
    Then I am on the dashboard
    When I open "/dashboard/customers"
    And I follow the "Brightline Studios" link
    Then I see the heading "Brightline Studios"
    When I follow the "Haifa warehouse" link
    Then I see the heading "Haifa warehouse"
    When I follow the "Mobile app" link
    Then I see the heading "Mobile app"
    When I open the "Work" tab
    Then the readings listed are "Site inspection (demo)"
    When I log out
    Then I am sent to the login page
