Feature: The source URL field

  @REQ-470-1
  Scenario: The source field shows a readable example in my language
    When I open the "Create New Comic" page in English, then in Swedish, on a 320 px wide screen
    Then the "Source" field's example has the link "https://example.com/article", then "https://example.com/artikel"
    And each example fits the field
