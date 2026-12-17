Feature: Example comics from an earlier visit

  v1 put three example comics in a new visitor's library. v2 shows none, and drops a stored
  example the visitor never changed.

  @REQ-326-2
  Scenario: Unchanged example comics from an earlier visit are removed
    Given I made a comic from the article "https://example.com/article"
    And my browser also stores the three bundled example comics from an earlier visit
    When I open my library
    Then it lists my comic
    And only my comic is saved in this browser

  @REQ-326-3
  Scenario: An example comic I changed stays as an ordinary comic
    Given my browser stores the three bundled example comics from an earlier visit, one renamed "Moon landing"
    When I open my library
    Then it lists "Moon landing"
    And its card reads its style and panel count with no "Example" part
    And only "Moon landing" is saved in this browser
