Feature: When this browser can't save a new comic

  @REQ-1077-3
  Scenario: A new comic that can't be saved keeps what I typed
    Given this browser can't save any more
    When I make a comic from a story
    Then the activity card says "The comic couldn't be saved in this browser." and "Free some space in your browser, then try again."
    And my story is still in the form, and no image file is left behind

  @REQ-1077-4
  Scenario: A comic I write that can't be saved keeps its title
    Given this browser can't save any more
    When I write a comic myself titled "The Lost Map"
    Then I see "Couldn't save the comic. Check that this browser allows storage, then try again."
    And the title still reads "The Lost Map"
