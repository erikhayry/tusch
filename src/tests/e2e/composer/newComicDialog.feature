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

  @REQ-790-1
  Scenario: What I typed is kept when I switch kind
    Given I opened the "Create New Comic" page and typed a story of 30 characters in "Source"
    When I choose "Write it yourself", type the title "The Lost Map", then choose "Quick strip" and then "Full comic"
    Then "Source" still holds my story
    When I choose "Write it yourself"
    Then "Title" still holds "The Lost Map"

  @REQ-790-2
  Scenario Outline: Create comic says what <kind> is missing
    When I open the "Create New Comic" page and choose "<kind>"
    Then "Create comic" looks dimmed, with "<line>" above it

    Examples:
      | kind              | line                            |
      | Quick strip       | Add a link or a story to start. |
      | Write it yourself | Add a title to start.           |

  @REQ-838-1
  Scenario Outline: Closing New comic after a reload puts focus on its way to start
    Given I opened New comic on "<kind>" from my library
    And I reload the page
    When I close it with <how>
    Then I see my library, with focus on "<kind>"

    Examples:
      | kind              | how     |
      | Full comic        | "Close" |
      | Quick strip       | Escape  |
      | Write it yourself | "Close" |
      | Kids comic        | Escape  |
