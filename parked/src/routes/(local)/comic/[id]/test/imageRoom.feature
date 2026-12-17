Feature: Room for captions and speech

  @REQ-423-3
  Scenario: The cover leaves room for the title
    Given I made a comic from the article "https://example.com/article"
    And I removed its cover
    When I add a cover and it finishes
    Then the cover request asks to keep the top-left corner free of faces, heads and key action, with only background there
