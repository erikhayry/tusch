Feature: Welcome section

  @REQ-234-1
  Scenario: A new visitor is welcomed with the key form
    Given I have never used the app
    When I open my library
    Then I see a welcome section with a key form above my comics

  @REQ-234-2
  Scenario: The welcome section is gone once I have made a comic
    Given I saved my OpenAI key
    And I made a comic from the article "https://example.com/article"
    When I open my library
    Then I see no welcome section
