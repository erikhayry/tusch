Feature: Reading a comic

  @REQ-474-1
  Scenario: Back to editing comes first on the end card
    Given I made a comic from the article "https://example.com/article"
    When I read it to the end
    Then the end card's actions are "Back to editing", "Download" and "Library", in that order on screen and by Tab
