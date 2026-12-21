Feature: Renaming a comic

  @REQ-398-2
  Scenario: The new title is kept after a reload
    Given I made a comic from the article "https://example.com/article"
    And I changed its title to "Moon landing"
    When I reload the page
    Then the comic page shows the title "Moon landing"

  @REQ-398-4
  Scenario: An empty title is refused
    Given I made a comic from the article "https://example.com/article"
    When I change its title to ""
    Then I see "Enter a title"
    And the comic keeps its original title

  @REQ-398-5
  Scenario: Spaces around the title are removed
    Given I made a comic from the article "https://example.com/article"
    When I change its title to "  Moon landing  "
    Then the comic page shows the title "Moon landing"

  @REQ-398-6
  Scenario: Rename an example comic I changed on an earlier visit
    Given my browser stores the three bundled example comics from an earlier visit, one renamed "The keepers"
    When I open it and change its title to "Moon landing"
    Then the comic page shows the title "Moon landing"

  @REQ-487-1
  Scenario Outline: A long title without spaces fits a phone on <page>
    Given I made a comic from the article "https://example.com/article"
    And I changed its title to "Ådalshändelserna_Vägen_till_Lunde_och_skotten_i_maj_1931"
    When I open <page> on a 320 px wide screen
    Then the page doesn't scroll sideways

    Examples:
      | page           |
      | the comic page |
      | my library     |
