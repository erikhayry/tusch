Feature: The New comic dialog

  @REQ-789-1
  Scenario: New comic opens over my library
    Given I go to my library
    When I choose "Full comic" from the ways to start
    Then a "New comic" dialog opens over my library with "Full comic" chosen and focus in "Source"
    When I close it
    Then I see my library, with focus on "Full comic"

  @REQ-789-2
  Scenario Outline: New comic opens again on the same kind after a reload
    Given I opened New comic on "<kind>" from my library
    When I reload the page
    Then the "New comic" dialog opens over my library with "<kind>" chosen

    Examples:
      | kind              |
      | Full comic        |
      | Quick strip       |
      | Write it yourself |
      | Kids comic        |

  @REQ-789-3
  Scenario: Create comic says what is missing
    When I open the "Create New Comic" page
    Then "Create comic" looks dimmed, with "Add a link or a story to start." above it
    When I press "Create comic"
    Then "Source" is marked invalid and says why, and no comic is made
    When I type a story of 20 characters
    Then "Create comic" no longer looks dimmed and the line is gone
