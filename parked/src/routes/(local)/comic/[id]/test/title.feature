Feature: Comic title

  @REQ-398-1
  Scenario: Rename a comic I made
    Given I made a comic from the article "https://example.com/article"
    When I change its title to "Moon landing"
    Then the comic page shows the title "Moon landing"
    And my library shows "Moon landing"

  @REQ-487-1
  Scenario Outline: A long title without spaces fits a phone on <page>
    Given I made a comic from the article "https://example.com/article"
    And I changed its title to "Ådalshändelserna_Vägen_till_Lunde_och_skotten_i_maj_1931"
    When I open <page> on a 320 px wide screen
    Then the page doesn't scroll sideways

    Examples:
      | page           |
      | my library     |
